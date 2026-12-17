import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppConfig,
  ChatMessage,
  InspectionBooking,
  PaymentRecord,
  Property,
  UserPublic,
} from '../src/types.ts';

export interface StoredUser extends UserPublic {
  passwordHash: string;
}

export interface DatabaseState {
  users: StoredUser[];
  properties: Property[];
  inspections: InspectionBooking[];
  messages: ChatMessage[];
  payments: PaymentRecord[];
  appConfig: AppConfig;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'homehubs-db.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function toPublicUser(user: StoredUser): UserPublic {
  const { passwordHash: _ignored, ...rest } = user;
  return rest;
}

export function createDefaultAppConfig(): AppConfig {
  return {
    appName: 'HOMEHUBS',
    announcementEnabled: false,
    announcementText: '',
    heroEyebrow: 'Nigerian Real Estate Marketplace',
    heroHeadline: 'Discover Nigerian spaces, book inspections directly.',
    heroSubheadline:
      'Connect with accredited real estate agents across Lagos, Abuja, Port Harcourt, and Ibadan. Explore verified listings on Google Maps and book physical or video inspections.',
    supportEmail: 'support@homehubs.ng',
    supportPhone: '+234 800 466 3482',
    monthlySubscriptionPriceNgn: 25000,
    monthlySubscriptionPerks:
      'Verified agent priority badge, unlimited active property listings, and direct inspection alerts.',
    boostTiers: [
      {
        id: 'boost-7d',
        label: '7-Day Neighborhood Spotlight',
        days: 7,
        priceNgn: 15000,
        description: 'Top placement within your neighborhood and city searches.',
      },
      {
        id: 'boost-14d',
        label: '14-Day City Priority',
        days: 14,
        priceNgn: 30000,
        description:
          'Highlighted map pin and top placement across all city filters.',
      },
      {
        id: 'boost-30d',
        label: '30-Day Nationwide Featured',
        days: 30,
        priceNgn: 55000,
        description:
          'Maximum marketplace exposure across all Nigerian cities for 30 days.',
      },
    ],
    enabledPaymentMethods: ['card', 'bank_transfer', 'ussd'],
    bankName: 'Providus Bank Nigeria',
    bankAccountNumber: '5400192837',
    bankAccountName: 'HOMEHUBS Realty Technologies Ltd',
    gatewayProviderLabel: 'Paystack / Nigerian Card & USSD',
    updatedAt: new Date().toISOString(),
  };
}

function createInitialSeed(): DatabaseState {
  return {
    users: [],
    properties: [],
    inspections: [],
    messages: [],
    payments: [],
    appConfig: createDefaultAppConfig(),
  };
}

export function loadDatabase(): DatabaseState {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createInitialSeed();
    saveDatabase(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    const normalized: DatabaseState = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      properties: Array.isArray(parsed.properties) ? parsed.properties : [],
      inspections: Array.isArray(parsed.inspections) ? parsed.inspections : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      appConfig: parsed.appConfig || createDefaultAppConfig(),
    };
    return normalized;
  } catch {
    const seed = createInitialSeed();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(state: DatabaseState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}
