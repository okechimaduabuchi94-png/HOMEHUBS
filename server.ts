import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  hashPassword,
  loadDatabase,
  saveDatabase,
  toPublicUser,
  verifyPassword,
} from './server/store.ts';
import type { StoredUser } from './server/store.ts';
import type {
  AgentSummary,
  AppConfig,
  BoostTierConfig,
  ChatMessage,
  InspectionBooking,
  InspectionStatus,
  PaymentMethodId,
  PaymentRecord,
  Property,
  PropertyPurpose,
  PropertyStatus,
  PropertyType,
  SubscriptionStatus,
  UserPublic,
  UserRole,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface SessionPayload {
  uid: string;
  exp: number;
}

function signToken(uid: string): string {
  const payload: SessionPayload = {
    uid,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as SessionPayload;
    if (!parsed.uid || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function constantTimeMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function sanitizeImageUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return '/src/assets/images/prop_lekki_duplex_1797536400091.jpg';
  }
  if (trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject invalid URLs
  }
  return '/src/assets/images/prop_lekki_duplex_1797536400091.jpg';
}

function extractAuthUser(req: Request): UserPublic | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) return null;
  const db = loadDatabase();
  const found = db.users.find((u) => u.id === payload.uid);
  return found ? toPublicUser(found) : null;
}

interface AuthedRequest extends Request {
  authUser?: UserPublic;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = extractAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = extractAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  req.authUser = user;
  next();
}

function buildThreadId(userA: string, userB: string): string {
  return [userA, userB].sort().join('__');
}

function activatePaymentEffect(
  db: ReturnType<typeof loadDatabase>,
  payment: PaymentRecord
) {
  if (payment.kind === 'subscription') {
    const idx = db.users.findIndex((u) => u.id === payment.userId);
    if (idx !== -1) {
      db.users[idx].subscriptionStatus = 'active';
      db.users[idx].subscriptionExpiresAt = new Date(
        Date.now() + 30 * 86400000
      ).toISOString();
    }
  } else if (payment.kind === 'property_boost' && payment.propertyId) {
    const pidx = db.properties.findIndex((p) => p.id === payment.propertyId);
    if (pidx !== -1) {
      const days = payment.boostDays || 7;
      const tier = db.appConfig.boostTiers.find(
        (t) => t.id === payment.boostTierId
      );
      db.properties[pidx].isBoosted = true;
      db.properties[pidx].boostTierLabel = tier?.label || `${days}-Day Boost`;
      db.properties[pidx].boostExpiresAt = new Date(
        Date.now() + days * 86400000
      ).toISOString();
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  loadDatabase();

  // --- Public App Config ---
  app.get('/api/config', (_req: Request, res: Response) => {
    const db = loadDatabase();
    res.json({ config: db.appConfig });
  });

  // --- Admin Bootstrap & Status ---
  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const db = loadDatabase();
    const hasAdmin = db.users.some((u) => u.role === 'admin');
    const envPasscodeConfigured = Boolean(
      process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
    );
    res.json({ hasAdmin, envPasscodeConfigured });
  });

  app.post('/api/admin/claim', (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    if (envPasscode.length > 0) {
      res.status(403).json({
        error:
          'Admin passcode is configured in server environment secrets. Use Admin Passcode sign-in.',
      });
      return;
    }

    const db = loadDatabase();
    if (db.users.some((u) => u.role === 'admin')) {
      res.status(403).json({
        error: 'An Admin account has already been claimed on this app.',
      });
      return;
    }

    const body = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };
    const name = (body.name || 'HOMEHUBS Admin').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (name.length < 2 || !email.includes('@') || password.length < 8) {
      res.status(400).json({
        error:
          'Provide an admin name, valid email address, and password of at least 8 characters.',
      });
      return;
    }

    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({
        error: 'This email is already registered to a non-admin account.',
      });
      return;
    }

    const adminUser: StoredUser = {
      id: `admin-${crypto.randomUUID().slice(0, 8)}`,
      name: name.slice(0, 100),
      email: email.slice(0, 120),
      phone: db.appConfig.supportPhone,
      role: 'admin',
      city: 'Lagos',
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    db.users.push(adminUser);
    saveDatabase(db);
    const token = signToken(adminUser.id);
    res.status(201).json({ token, user: toPublicUser(adminUser) });
  });

  app.post('/api/auth/admin-login', (req: Request, res: Response) => {
    const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
    const body = req.body as {
      passcode?: string;
      email?: string;
      password?: string;
    };

    const db = loadDatabase();

    if (envPasscode.length > 0) {
      const submitted = (body.passcode || '').trim();
      if (!submitted || !constantTimeMatch(submitted, envPasscode)) {
        res.status(401).json({ error: 'Invalid admin passcode.' });
        return;
      }
      let adminUser = db.users.find((u) => u.role === 'admin');
      if (!adminUser) {
        adminUser = {
          id: `admin-${crypto.randomUUID().slice(0, 8)}`,
          name: 'HOMEHUBS Admin',
          email: (body.email || db.appConfig.supportEmail).toLowerCase(),
          phone: db.appConfig.supportPhone,
          role: 'admin',
          city: 'Lagos',
          createdAt: new Date().toISOString(),
          passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        };
        db.users.push(adminUser);
        saveDatabase(db);
      }
      const token = signToken(adminUser.id);
      res.json({ token, user: toPublicUser(adminUser) });
      return;
    }

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const adminUser = db.users.find(
      (u) => u.role === 'admin' && u.email.toLowerCase() === email
    );
    if (!adminUser || !verifyPassword(password, adminUser.passwordHash)) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }
    const token = signToken(adminUser.id);
    res.json({ token, user: toPublicUser(adminUser) });
  });

  // --- Standard User Auth Routes ---
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const user = extractAuthUser(req);
    res.json({ user });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = req.body as {
      email?: string;
      password?: string;
    };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = loadDatabase();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken(user.id);
    res.json({ token, user: toPublicUser(user) });
  });

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const body = req.body as {
      name?: string;
      email?: string;
      password?: string;
      phone?: string;
      role?: string;
      agencyName?: string;
      licenseRef?: string;
      city?: string;
      neighborhoods?: string[];
      bio?: string;
    };

    const name = body.name?.trim() || '';
    const email = body.email?.trim().toLowerCase() || '';
    const password = body.password || '';
    const phone = body.phone?.trim() || '';
    // Only client or agent can self-register
    const role: UserRole = body.role === 'agent' ? 'agent' : 'client';

    if (name.length < 2 || !email.includes('@') || password.length < 6) {
      res.status(400).json({
        error:
          'Provide a full name, valid email, and password (at least 6 characters).',
      });
      return;
    }
    if (phone.length < 7) {
      res.status(400).json({
        error: 'Please enter a valid Nigerian phone number.',
      });
      return;
    }

    const db = loadDatabase();
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({
        error: 'An account with this email already exists.',
      });
      return;
    }

    const id = `${role}-${crypto.randomUUID().slice(0, 8)}`;
    const newUser: StoredUser = {
      id,
      name: name.slice(0, 100),
      email: email.slice(0, 120),
      phone: phone.slice(0, 30),
      role,
      city: (body.city?.trim() || 'Lagos').slice(0, 60),
      ...(role === 'agent'
        ? {
            agencyName: (body.agencyName?.trim() || `${name} Realty`).slice(
              0,
              100
            ),
            licenseRef: (body.licenseRef?.trim() || 'LASRERA/PENDING').slice(
              0,
              60
            ),
            neighborhoods: Array.isArray(body.neighborhoods)
              ? body.neighborhoods.slice(0, 6).map((n) => String(n).trim())
              : [body.city?.trim() || 'Lekki Phase 1'],
            bio: (
              body.bio?.trim() ||
              'Licensed Nigerian real estate advisor connecting buyers and renters with verified properties.'
            ).slice(0, 400),
            verifiedAgent: false,
            subscriptionStatus: 'inactive',
            responseTime: 'Under 30 mins',
          }
        : {}),
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };

    db.users.push(newUser);
    saveDatabase(db);
    const token = signToken(newUser.id);
    res.status(201).json({ token, user: toPublicUser(newUser) });
  });

  // --- Agents Directory ---
  app.get('/api/agents', (_req: Request, res: Response) => {
    const db = loadDatabase();
    const agents: AgentSummary[] = db.users
      .filter((u) => u.role === 'agent')
      .map((u) => {
        const activeListingsCount = db.properties.filter(
          (p) => p.agentId === u.id && p.status !== 'closed'
        ).length;
        return {
          ...toPublicUser(u),
          activeListingsCount,
        };
      });
    res.json({ agents });
  });

  // --- Properties ---
  app.get('/api/properties', (req: Request, res: Response) => {
    const { city, purpose, propertyType, q, agentId } = req.query as Record<
      string,
      string | undefined
    >;
    const db = loadDatabase();
    let list = [...db.properties];

    if (city && city !== 'All') {
      list = list.filter(
        (p) => p.city.toLowerCase() === city.toLowerCase()
      );
    }
    if (purpose && purpose !== 'all') {
      list = list.filter((p) => p.purpose === purpose);
    }
    if (propertyType && propertyType !== 'All') {
      list = list.filter((p) => p.propertyType === propertyType);
    }
    if (agentId) {
      list = list.filter((p) => p.agentId === agentId);
    }
    if (q && q.trim()) {
      const term = q.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(term) ||
          p.neighborhood.toLowerCase().includes(term) ||
          p.city.toLowerCase().includes(term) ||
          p.address.toLowerCase().includes(term) ||
          p.agentName.toLowerCase().includes(term) ||
          p.agentAgency.toLowerCase().includes(term)
      );
    }

    const nowMs = Date.now();
    const isActiveBoost = (p: Property) =>
      Boolean(
        p.isBoosted &&
          (!p.boostExpiresAt || new Date(p.boostExpiresAt).getTime() > nowMs)
      );

    list.sort((a, b) => {
      const boostDiff = Number(isActiveBoost(b)) - Number(isActiveBoost(a));
      if (boostDiff !== 0) return boostDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    res.json({ properties: list });
  });

  app.post(
    '/api/properties',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      if (user.role !== 'agent' && user.role !== 'admin') {
        res.status(403).json({
          error: 'Only registered Real Estate Agents or Admins can post properties.',
        });
        return;
      }

      const body = req.body as Partial<Property>;
      const title = body.title?.trim() || '';
      const city = body.city?.trim() || '';
      const neighborhood = body.neighborhood?.trim() || '';
      const address = body.address?.trim() || '';
      const priceNgn = Number(body.priceNgn);
      const lat = Number(body.lat);
      const lng = Number(body.lng);

      if (
        title.length < 6 ||
        !city ||
        !neighborhood ||
        !address ||
        !Number.isFinite(priceNgn) ||
        priceNgn <= 0
      ) {
        res.status(400).json({
          error:
            'Please provide a descriptive title, valid Naira price, city, neighborhood, and street address.',
        });
        return;
      }

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        res.status(400).json({
          error: 'Valid map coordinates (latitude and longitude) are required.',
        });
        return;
      }

      const validPurpose: PropertyPurpose =
        body.purpose === 'rent' || body.purpose === 'shortlet'
          ? body.purpose
          : 'sale';

      const allowedTypes: PropertyType[] = [
        'Detached Duplex',
        'Terrace',
        'Penthouse',
        'Apartment',
        'Commercial',
        'Land',
      ];
      const propertyType: PropertyType = allowedTypes.includes(
        body.propertyType as PropertyType
      )
        ? (body.propertyType as PropertyType)
        : 'Detached Duplex';

      const pricePeriod =
        validPurpose === 'rent'
          ? 'year'
          : validPurpose === 'shortlet'
            ? 'night'
            : 'total';

      const db = loadDatabase();
      const newProperty: Property = {
        id: `prop-${crypto.randomUUID().slice(0, 8)}`,
        agentId: user.id,
        agentName: user.name,
        agentAgency:
          user.agencyName ||
          (user.role === 'admin' ? 'HOMEHUBS Direct' : `${user.name} Realty`),
        agentPhone: user.phone,
        agentVerified: Boolean(user.verifiedAgent || user.role === 'admin'),
        title: title.slice(0, 140),
        purpose: validPurpose,
        propertyType,
        priceNgn: Math.round(priceNgn),
        pricePeriod,
        city: city.slice(0, 60),
        state: (body.state?.trim() || `${city} State`).slice(0, 60),
        neighborhood: neighborhood.slice(0, 80),
        address: address.slice(0, 200),
        lat,
        lng,
        bedrooms: Math.max(0, Math.min(20, Number(body.bedrooms) || 0)),
        bathrooms: Math.max(0, Math.min(20, Number(body.bathrooms) || 0)),
        areaSqm: Math.max(20, Math.min(50000, Number(body.areaSqm) || 350)),
        titleDocument: (
          body.titleDocument?.trim() || "Governor's Consent"
        ).slice(0, 80),
        features: Array.isArray(body.features)
          ? body.features
              .map((f) => String(f).trim())
              .filter(Boolean)
              .slice(0, 10)
          : ['Gated Security', 'Borehole & Power Backup'],
        description: (
          body.description?.trim() ||
          'Well-appointed Nigerian property listed by a registered agent.'
        ).slice(0, 1500),
        imageUrl: sanitizeImageUrl(body.imageUrl),
        status: 'available',
        isBoosted: false,
        createdAt: new Date().toISOString(),
      };

      db.properties.unshift(newProperty);
      saveDatabase(db);
      res.status(201).json({ property: newProperty });
    }
  );

  app.patch(
    '/api/properties/:id',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadDatabase();
      const idx = db.properties.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }
      if (db.properties[idx].agentId !== user.id && user.role !== 'admin') {
        res.status(403).json({ error: 'You can only update your own listings.' });
        return;
      }

      const { status, priceNgn } = req.body as {
        status?: PropertyStatus;
        priceNgn?: number;
      };
      if (
        status &&
        (status === 'available' ||
          status === 'under_offer' ||
          status === 'closed')
      ) {
        db.properties[idx].status = status;
      }
      if (
        priceNgn !== undefined &&
        Number.isFinite(Number(priceNgn)) &&
        Number(priceNgn) > 0
      ) {
        db.properties[idx].priceNgn = Math.round(Number(priceNgn));
      }
      saveDatabase(db);
      res.json({ property: db.properties[idx] });
    }
  );

  app.delete(
    '/api/properties/:id',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadDatabase();
      const target = db.properties.find((p) => p.id === req.params.id);
      if (!target) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }
      if (target.agentId !== user.id && user.role !== 'admin') {
        res.status(403).json({ error: 'You can only delete your own listings.' });
        return;
      }
      db.properties = db.properties.filter((p) => p.id !== req.params.id);
      saveDatabase(db);
      res.json({ deleted: true });
    }
  );

  // --- Payments (Boosting Properties & Monthly App Subscription) ---
  app.get('/api/payments', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const db = loadDatabase();
    const list =
      user.role === 'admin'
        ? [...db.payments]
        : db.payments.filter((p) => p.userId === user.id);
    list.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ payments: list });
  });

  app.post(
    '/api/payments',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      if (user.role !== 'agent' && user.role !== 'admin') {
        res.status(403).json({
          error: 'Only registered Real Estate Agents can purchase subscriptions or property boosts.',
        });
        return;
      }

      const body = req.body as {
        kind?: 'subscription' | 'property_boost';
        method?: PaymentMethodId;
        propertyId?: string;
        boostTierId?: string;
        payerNote?: string;
        cardLast4?: string;
      };

      const kind = body.kind;
      const method = body.method;
      if (kind !== 'subscription' && kind !== 'property_boost') {
        res.status(400).json({ error: 'Invalid payment type.' });
        return;
      }
      if (
        method !== 'card' &&
        method !== 'bank_transfer' &&
        method !== 'ussd'
      ) {
        res.status(400).json({ error: 'Unsupported payment method.' });
        return;
      }

      const db = loadDatabase();
      if (!db.appConfig.enabledPaymentMethods.includes(method)) {
        res.status(400).json({
          error: 'This payment method is currently disabled by the administrator.',
        });
        return;
      }

      let amountNgn = 0;
      let property: Property | undefined;
      let boostDays: number | undefined;
      let boostTierId: string | undefined;

      if (kind === 'subscription') {
        amountNgn = db.appConfig.monthlySubscriptionPriceNgn;
      } else {
        property = db.properties.find((p) => p.id === body.propertyId);
        if (!property) {
          res.status(404).json({ error: 'Property listing not found.' });
          return;
        }
        if (property.agentId !== user.id && user.role !== 'admin') {
          res.status(403).json({
            error: 'You can only boost your own property listings.',
          });
          return;
        }
        const tier = db.appConfig.boostTiers.find(
          (t) => t.id === body.boostTierId
        );
        if (!tier) {
          res.status(400).json({ error: 'Select a valid boost package.' });
          return;
        }
        amountNgn = tier.priceNgn;
        boostDays = tier.days;
        boostTierId = tier.id;
      }

      if (method === 'bank_transfer' && (!body.payerNote || body.payerNote.trim().length < 4)) {
        res.status(400).json({
          error: 'Enter the bank transfer sender name or transfer reference.',
        });
        return;
      }

      const cleanLast4 =
        method === 'card' && body.cardLast4
          ? body.cardLast4.replace(/\D/g, '').slice(-4)
          : undefined;

      const now = new Date().toISOString();
      const status =
        method === 'bank_transfer' ? 'pending_verification' : 'paid';

      const payment: PaymentRecord = {
        id: `pay-${crypto.randomUUID().slice(0, 8)}`,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        kind,
        method,
        amountNgn,
        reference: `HH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        status,
        ...(property
          ? { propertyId: property.id, propertyTitle: property.title }
          : {}),
        ...(boostTierId ? { boostTierId, boostDays } : {}),
        ...(body.payerNote ? { payerNote: body.payerNote.trim().slice(0, 200) } : {}),
        ...(cleanLast4 ? { maskedCardLast4: cleanLast4 } : {}),
        createdAt: now,
        updatedAt: now,
      };

      db.payments.unshift(payment);

      if (status === 'paid') {
        activatePaymentEffect(db, payment);
      } else if (kind === 'subscription') {
        const uIdx = db.users.findIndex((u) => u.id === user.id);
        if (uIdx !== -1 && db.users[uIdx].subscriptionStatus !== 'active') {
          db.users[uIdx].subscriptionStatus = 'pending';
        }
      }

      saveDatabase(db);
      const updatedUser = db.users.find((u) => u.id === user.id);
      const updatedProp = property
        ? db.properties.find((p) => p.id === property.id)
        : undefined;

      res.status(201).json({
        payment,
        user: updatedUser ? toPublicUser(updatedUser) : user,
        property: updatedProp,
      });
    }
  );

  // --- Admin Dashboard APIs ---
  app.get(
    '/api/admin/overview',
    requireAdmin,
    (_req: AuthedRequest, res: Response) => {
      const db = loadDatabase();
      const agents: AgentSummary[] = db.users
        .filter((u) => u.role === 'agent')
        .map((u) => ({
          ...toPublicUser(u),
          activeListingsCount: db.properties.filter(
            (p) => p.agentId === u.id && p.status !== 'closed'
          ).length,
        }));
      const clientsCount = db.users.filter((u) => u.role === 'client').length;
      res.json({
        config: db.appConfig,
        properties: db.properties,
        agents,
        clientsCount,
        inspections: db.inspections,
        payments: db.payments,
      });
    }
  );

  app.patch(
    '/api/admin/config',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const db = loadDatabase();
      const body = req.body as Partial<AppConfig>;
      const next: AppConfig = { ...db.appConfig };

      if (typeof body.announcementEnabled === 'boolean') {
        next.announcementEnabled = body.announcementEnabled;
      }
      if (typeof body.announcementText === 'string') {
        next.announcementText = body.announcementText.trim().slice(0, 240);
      }
      if (typeof body.heroEyebrow === 'string' && body.heroEyebrow.trim()) {
        next.heroEyebrow = body.heroEyebrow.trim().slice(0, 100);
      }
      if (typeof body.heroHeadline === 'string' && body.heroHeadline.trim()) {
        next.heroHeadline = body.heroHeadline.trim().slice(0, 160);
      }
      if (
        typeof body.heroSubheadline === 'string' &&
        body.heroSubheadline.trim()
      ) {
        next.heroSubheadline = body.heroSubheadline.trim().slice(0, 500);
      }
      if (typeof body.supportEmail === 'string' && body.supportEmail.trim()) {
        next.supportEmail = body.supportEmail.trim().slice(0, 120);
      }
      if (typeof body.supportPhone === 'string' && body.supportPhone.trim()) {
        next.supportPhone = body.supportPhone.trim().slice(0, 40);
      }
      if (
        body.monthlySubscriptionPriceNgn !== undefined &&
        Number.isFinite(Number(body.monthlySubscriptionPriceNgn)) &&
        Number(body.monthlySubscriptionPriceNgn) >= 0
      ) {
        next.monthlySubscriptionPriceNgn = Math.round(
          Number(body.monthlySubscriptionPriceNgn)
        );
      }
      if (typeof body.monthlySubscriptionPerks === 'string') {
        next.monthlySubscriptionPerks = body.monthlySubscriptionPerks
          .trim()
          .slice(0, 300);
      }
      if (Array.isArray(body.boostTiers) && body.boostTiers.length > 0) {
        next.boostTiers = body.boostTiers.slice(0, 5).map((t: BoostTierConfig) => ({
          id: String(t.id || crypto.randomUUID().slice(0, 6)).slice(0, 40),
          label: String(t.label || 'Spotlight Boost').trim().slice(0, 80),
          days: Math.max(1, Math.min(365, Math.round(Number(t.days) || 7))),
          priceNgn: Math.max(0, Math.round(Number(t.priceNgn) || 0)),
          description: String(t.description || '').trim().slice(0, 200),
        }));
      }
      if (Array.isArray(body.enabledPaymentMethods)) {
        const valid: PaymentMethodId[] = body.enabledPaymentMethods.filter(
          (m): m is PaymentMethodId =>
            m === 'card' || m === 'bank_transfer' || m === 'ussd'
        );
        if (valid.length > 0) {
          next.enabledPaymentMethods = Array.from(new Set(valid));
        }
      }
      if (typeof body.bankName === 'string') {
        next.bankName = body.bankName.trim().slice(0, 100);
      }
      if (typeof body.bankAccountNumber === 'string') {
        next.bankAccountNumber = body.bankAccountNumber.trim().slice(0, 30);
      }
      if (typeof body.bankAccountName === 'string') {
        next.bankAccountName = body.bankAccountName.trim().slice(0, 120);
      }
      if (typeof body.gatewayProviderLabel === 'string') {
        next.gatewayProviderLabel = body.gatewayProviderLabel
          .trim()
          .slice(0, 100);
      }

      next.updatedAt = new Date().toISOString();
      db.appConfig = next;
      saveDatabase(db);
      res.json({ config: db.appConfig });
    }
  );

  app.patch(
    '/api/admin/properties/:id',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const db = loadDatabase();
      const idx = db.properties.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }

      const body = req.body as Partial<Property>;
      const prop = db.properties[idx];
      if (typeof body.title === 'string' && body.title.trim()) {
        prop.title = body.title.trim().slice(0, 140);
      }
      if (typeof body.city === 'string' && body.city.trim()) {
        prop.city = body.city.trim().slice(0, 60);
      }
      if (typeof body.neighborhood === 'string' && body.neighborhood.trim()) {
        prop.neighborhood = body.neighborhood.trim().slice(0, 80);
      }
      if (typeof body.address === 'string' && body.address.trim()) {
        prop.address = body.address.trim().slice(0, 200);
      }
      if (typeof body.description === 'string') {
        prop.description = body.description.trim().slice(0, 1500);
      }
      if (typeof body.titleDocument === 'string' && body.titleDocument.trim()) {
        prop.titleDocument = body.titleDocument.trim().slice(0, 80);
      }
      if (
        body.priceNgn !== undefined &&
        Number.isFinite(Number(body.priceNgn)) &&
        Number(body.priceNgn) > 0
      ) {
        prop.priceNgn = Math.round(Number(body.priceNgn));
      }
      if (
        body.status === 'available' ||
        body.status === 'under_offer' ||
        body.status === 'closed'
      ) {
        prop.status = body.status;
      }
      if (typeof body.isBoosted === 'boolean') {
        prop.isBoosted = body.isBoosted;
        if (body.isBoosted) {
          prop.boostTierLabel =
            body.boostTierLabel?.trim() || 'Admin Featured Spotlight';
          prop.boostExpiresAt =
            body.boostExpiresAt ||
            new Date(Date.now() + 14 * 86400000).toISOString();
        } else {
          delete prop.boostTierLabel;
          delete prop.boostExpiresAt;
        }
      }

      saveDatabase(db);
      res.json({ property: prop });
    }
  );

  app.delete(
    '/api/admin/properties/:id',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const db = loadDatabase();
      const exists = db.properties.some((p) => p.id === req.params.id);
      if (!exists) {
        res.status(404).json({ error: 'Property not found.' });
        return;
      }
      db.properties = db.properties.filter((p) => p.id !== req.params.id);
      saveDatabase(db);
      res.json({ deleted: true });
    }
  );

  app.patch(
    '/api/admin/agents/:id',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const db = loadDatabase();
      const idx = db.users.findIndex(
        (u) => u.id === req.params.id && u.role === 'agent'
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Agent not found.' });
        return;
      }
      const { verifiedAgent, subscriptionStatus } = req.body as {
        verifiedAgent?: boolean;
        subscriptionStatus?: SubscriptionStatus;
      };
      if (typeof verifiedAgent === 'boolean') {
        db.users[idx].verifiedAgent = verifiedAgent;
        db.properties.forEach((p) => {
          if (p.agentId === db.users[idx].id) {
            p.agentVerified = verifiedAgent;
          }
        });
      }
      if (
        subscriptionStatus === 'active' ||
        subscriptionStatus === 'inactive' ||
        subscriptionStatus === 'pending'
      ) {
        db.users[idx].subscriptionStatus = subscriptionStatus;
        if (subscriptionStatus === 'active') {
          db.users[idx].subscriptionExpiresAt = new Date(
            Date.now() + 30 * 86400000
          ).toISOString();
        } else if (subscriptionStatus === 'inactive') {
          delete db.users[idx].subscriptionExpiresAt;
        }
      }
      saveDatabase(db);
      res.json({ agent: toPublicUser(db.users[idx]) });
    }
  );

  app.patch(
    '/api/admin/payments/:id',
    requireAdmin,
    (req: AuthedRequest, res: Response) => {
      const db = loadDatabase();
      const idx = db.payments.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Payment record not found.' });
        return;
      }
      const { status } = req.body as { status?: 'paid' | 'rejected' };
      if (status !== 'paid' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be paid or rejected.' });
        return;
      }
      const payment = db.payments[idx];
      payment.status = status;
      payment.updatedAt = new Date().toISOString();

      if (status === 'paid') {
        activatePaymentEffect(db, payment);
      } else if (payment.kind === 'subscription') {
        const uIdx = db.users.findIndex((u) => u.id === payment.userId);
        if (uIdx !== -1 && db.users[uIdx].subscriptionStatus === 'pending') {
          db.users[uIdx].subscriptionStatus = 'inactive';
        }
      }

      saveDatabase(db);
      res.json({ payment });
    }
  );

  // --- Inspection Bookings ---
  app.get(
    '/api/inspections',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadDatabase();
      const relevant = db.inspections
        .filter(
          (i) =>
            user.role === 'admin' ||
            i.clientId === user.id ||
            i.agentId === user.id
        )
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      res.json({ inspections: relevant });
    }
  );

  app.post('/api/inspections', (req: Request, res: Response) => {
    const authUser = extractAuthUser(req);
    const body = req.body as {
      propertyId?: string;
      clientName?: string;
      clientEmail?: string;
      clientPhone?: string;
      preferredDate?: string;
      preferredTime?: string;
      mode?: 'in_person' | 'virtual';
      notes?: string;
    };

    const db = loadDatabase();
    const property = db.properties.find((p) => p.id === body.propertyId);
    if (!property) {
      res.status(404).json({ error: 'Property listing not found.' });
      return;
    }

    const clientName = (body.clientName || authUser?.name || '').trim();
    const clientEmail = (body.clientEmail || authUser?.email || '').trim();
    const clientPhone = (body.clientPhone || authUser?.phone || '').trim();
    const preferredDate = (body.preferredDate || '').trim();
    const preferredTime = (body.preferredTime || '').trim();

    if (
      clientName.length < 2 ||
      !clientEmail.includes('@') ||
      clientPhone.length < 7 ||
      !preferredDate ||
      !preferredTime
    ) {
      res.status(400).json({
        error:
          'Please provide your name, email, Nigerian phone number, preferred date, and time slot.',
      });
      return;
    }

    const now = new Date().toISOString();
    const booking: InspectionBooking = {
      id: `insp-${crypto.randomUUID().slice(0, 8)}`,
      propertyId: property.id,
      propertyTitle: property.title,
      propertyCity: property.city,
      propertyNeighborhood: property.neighborhood,
      propertyImageUrl: property.imageUrl,
      propertyPriceNgn: property.priceNgn,
      propertyPricePeriod: property.pricePeriod,
      agentId: property.agentId,
      agentName: property.agentName,
      agentAgency: property.agentAgency,
      clientId: authUser?.id || `guest-${clientEmail.toLowerCase()}`,
      clientName: clientName.slice(0, 100),
      clientEmail: clientEmail.slice(0, 120),
      clientPhone: clientPhone.slice(0, 30),
      preferredDate,
      preferredTime,
      mode: body.mode === 'virtual' ? 'virtual' : 'in_person',
      notes: (body.notes || '').trim().slice(0, 500),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    db.inspections.unshift(booking);
    saveDatabase(db);
    res.status(201).json({ inspection: booking });
  });

  app.patch(
    '/api/inspections/:id',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadDatabase();
      const idx = db.inspections.findIndex((i) => i.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Inspection booking not found.' });
        return;
      }

      const booking = db.inspections[idx];
      const { status, agentNote, preferredDate, preferredTime } = req.body as {
        status?: InspectionStatus;
        agentNote?: string;
        preferredDate?: string;
        preferredTime?: string;
      };

      const isAgentOwner =
        booking.agentId === user.id || user.role === 'admin';
      const isClientOwner = booking.clientId === user.id;

      if (!isAgentOwner && !isClientOwner) {
        res.status(403).json({ error: 'Not authorized to update this booking.' });
        return;
      }

      if (isClientOwner && !isAgentOwner) {
        if (status !== 'cancelled') {
          res.status(403).json({
            error: 'Clients can only cancel their requested inspection.',
          });
          return;
        }
        booking.status = 'cancelled';
      } else if (isAgentOwner) {
        const validStatuses: InspectionStatus[] = [
          'pending',
          'confirmed',
          'rescheduled',
          'completed',
          'declined',
        ];
        if (status && validStatuses.includes(status)) {
          booking.status = status;
        }
        if (agentNote !== undefined) {
          booking.agentNote = agentNote.trim().slice(0, 400);
        }
        if (preferredDate) {
          booking.preferredDate = preferredDate;
        }
        if (preferredTime) {
          booking.preferredTime = preferredTime;
        }
      }

      booking.updatedAt = new Date().toISOString();
      saveDatabase(db);
      res.json({ inspection: booking });
    }
  );

  // --- Client-Agent Messages ---
  app.get(
    '/api/messages',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const db = loadDatabase();
      const userMessages = db.messages
        .filter((m) => m.senderId === user.id || m.recipientId === user.id)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
      res.json({ messages: userMessages });
    }
  );

  app.post(
    '/api/messages',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      const { recipientId, propertyId, body } = req.body as {
        recipientId?: string;
        propertyId?: string;
        body?: string;
      };

      const text = body?.trim() || '';
      if (!recipientId || text.length < 1) {
        res
          .status(400)
          .json({ error: 'Recipient and message text are required.' });
        return;
      }

      const db = loadDatabase();
      const recipient = db.users.find((u) => u.id === recipientId);
      if (!recipient) {
        res.status(404).json({ error: 'Recipient not found.' });
        return;
      }
      if (recipient.id === user.id) {
        res.status(400).json({ error: 'Cannot send a message to yourself.' });
        return;
      }

      const property = propertyId
        ? db.properties.find((p) => p.id === propertyId)
        : undefined;

      const msg: ChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}`,
        threadId: buildThreadId(user.id, recipient.id),
        ...(property
          ? { propertyId: property.id, propertyTitle: property.title }
          : {}),
        senderId: user.id,
        senderName: user.name,
        senderRole: user.role,
        recipientId: recipient.id,
        recipientName: recipient.name,
        body: text.slice(0, 1200),
        createdAt: new Date().toISOString(),
      };

      db.messages.push(msg);
      saveDatabase(db);
      res.status(201).json({ message: msg });
    }
  );

  // Vite dev middleware vs Production static serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HOMEHUBS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
