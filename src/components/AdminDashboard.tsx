import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AgentSummary,
  AppConfig,
  BoostTierConfig,
  InspectionBooking,
  PaymentMethodId,
  PaymentRecord,
  Property,
  PropertyStatus,
  SubscriptionStatus,
  UserPublic,
} from '../types';
import { apiRequest, setAuthToken } from '../utils/api';
import { formatDateTime, formatNaira } from '../utils/format';

interface AdminDashboardProps {
  currentUser: UserPublic | null;
  onAdminAuthenticated: (user: UserPublic) => void;
  onConfigUpdated: (config: AppConfig) => void;
  onPropertiesUpdated: (properties: Property[]) => void;
  onAgentsUpdated: (agents: AgentSummary[]) => void;
}

type AdminSection = 'config' | 'properties' | 'agents' | 'payments';

interface AdminStatusResponse {
  hasAdmin: boolean;
  envPasscodeConfigured: boolean;
}

interface AdminOverviewResponse {
  config: AppConfig;
  properties: Property[];
  agents: AgentSummary[];
  clientsCount: number;
  inspections: InspectionBooking[];
  payments: PaymentRecord[];
}

export function AdminDashboard({
  currentUser,
  onAdminAuthenticated,
  onConfigUpdated,
  onPropertiesUpdated,
  onAgentsUpdated,
}: AdminDashboardProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [adminStatus, setAdminStatus] = useState<AdminStatusResponse>({
    hasAdmin: false,
    envPasscodeConfigured: false,
  });

  // Auth / First-run setup form
  const [authName, setAuthName] = useState('HOMEHUBS Admin');
  const [authEmail, setAuthEmail] = useState('okechimaduabuchi94@gmail.com');
  const [authPassword, setAuthPassword] = useState('');
  const [authPasscode, setAuthPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Overview state
  const [section, setSection] = useState<AdminSection>('config');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Editable config draft
  const [configDraft, setConfigDraft] = useState<AppConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Inline property edit state
  const [editingPropertyId, setEditingPropertyId] = useState<string | null>(
    null
  );
  const [propDraft, setPropDraft] = useState<{
    title: string;
    city: string;
    neighborhood: string;
    address: string;
    priceNgn: string;
    status: PropertyStatus;
    titleDocument: string;
    isBoosted: boolean;
  } | null>(null);

  const isAdmin = currentUser?.role === 'admin';

  useEffect(() => {
    let active = true;
    apiRequest<AdminStatusResponse>('/api/admin/status')
      .then((res) => {
        if (active) setAdminStatus(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    setErrorMsg(null);
    try {
      const data = await apiRequest<AdminOverviewResponse>('/api/admin/overview');
      setOverview(data);
      setConfigDraft(data.config);
      onConfigUpdated(data.config);
      onPropertiesUpdated(data.properties);
      onAgentsUpdated(data.agents);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load admin overview.'
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [onAgentsUpdated, onConfigUpdated, onPropertiesUpdated]);

  useEffect(() => {
    if (isAdmin) {
      void loadOverview();
    }
  }, [isAdmin, loadOverview]);

  async function handleAdminAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (adminStatus.envPasscodeConfigured) {
        const res = await apiRequest<{ token: string; user: UserPublic }>(
          '/api/auth/admin-login',
          {
            method: 'POST',
            body: JSON.stringify({ passcode: authPasscode, email: authEmail }),
          }
        );
        setAuthToken(res.token);
        onAdminAuthenticated(res.user);
      } else if (!adminStatus.hasAdmin) {
        const res = await apiRequest<{ token: string; user: UserPublic }>(
          '/api/admin/claim',
          {
            method: 'POST',
            body: JSON.stringify({
              name: authName,
              email: authEmail,
              password: authPassword,
            }),
          }
        );
        setAuthToken(res.token);
        setAdminStatus((prev) => ({ ...prev, hasAdmin: true }));
        onAdminAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserPublic }>(
          '/api/auth/admin-login',
          {
            method: 'POST',
            body: JSON.stringify({
              email: authEmail,
              password: authPassword,
            }),
          }
        );
        setAuthToken(res.token);
        onAdminAuthenticated(res.user);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Admin authentication failed.'
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    if (!configDraft) return;
    setSavingConfig(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ config: AppConfig }>('/api/admin/config', {
        method: 'PATCH',
        body: JSON.stringify(configDraft),
      });
      setConfigDraft(res.config);
      setOverview((prev) => (prev ? { ...prev, config: res.config } : prev));
      onConfigUpdated(res.config);
      setFeedback('App settings, copy, and payment pricing updated live.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to save app configuration.'
      );
    } finally {
      setSavingConfig(false);
    }
  }

  function togglePaymentMethod(methodId: PaymentMethodId) {
    if (!configDraft) return;
    const exists = configDraft.enabledPaymentMethods.includes(methodId);
    const next = exists
      ? configDraft.enabledPaymentMethods.filter((m) => m !== methodId)
      : [...configDraft.enabledPaymentMethods, methodId];
    if (next.length === 0) return;
    setConfigDraft({ ...configDraft, enabledPaymentMethods: next });
  }

  function updateBoostTier(
    index: number,
    patch: Partial<BoostTierConfig>
  ) {
    if (!configDraft) return;
    const nextTiers = configDraft.boostTiers.map((t, i) =>
      i === index ? { ...t, ...patch } : t
    );
    setConfigDraft({ ...configDraft, boostTiers: nextTiers });
  }

  function addBoostTier() {
    if (!configDraft || configDraft.boostTiers.length >= 5) return;
    setConfigDraft({
      ...configDraft,
      boostTiers: [
        ...configDraft.boostTiers,
        {
          id: `boost-${Date.now().toString(36)}`,
          label: 'Custom Spotlight Package',
          days: 10,
          priceNgn: 20000,
          description: 'Featured property visibility across HOMEHUBS.',
        },
      ],
    });
  }

  function removeBoostTier(index: number) {
    if (!configDraft || configDraft.boostTiers.length <= 1) return;
    setConfigDraft({
      ...configDraft,
      boostTiers: configDraft.boostTiers.filter((_, i) => i !== index),
    });
  }

  function startEditProperty(p: Property) {
    setEditingPropertyId(p.id);
    setPropDraft({
      title: p.title,
      city: p.city,
      neighborhood: p.neighborhood,
      address: p.address,
      priceNgn: String(p.priceNgn),
      status: p.status,
      titleDocument: p.titleDocument,
      isBoosted: Boolean(p.isBoosted),
    });
  }

  async function savePropertyEdit(propertyId: string) {
    if (!propDraft) return;
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ property: Property }>(
        `/api/admin/properties/${propertyId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            title: propDraft.title,
            city: propDraft.city,
            neighborhood: propDraft.neighborhood,
            address: propDraft.address,
            priceNgn: Number(propDraft.priceNgn),
            status: propDraft.status,
            titleDocument: propDraft.titleDocument,
            isBoosted: propDraft.isBoosted,
          }),
        }
      );
      setEditingPropertyId(null);
      setPropDraft(null);
      setFeedback('Property listing updated by Admin.');
      if (overview) {
        const nextProps = overview.properties.map((p) =>
          p.id === propertyId ? res.property : p
        );
        setOverview({ ...overview, properties: nextProps });
        onPropertiesUpdated(nextProps);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update property.'
      );
    }
  }

  async function handleAdminDeleteProperty(propertyId: string) {
    setFeedback(null);
    setErrorMsg(null);
    try {
      await apiRequest(`/api/admin/properties/${propertyId}`, {
        method: 'DELETE',
      });
      if (overview) {
        const nextProps = overview.properties.filter((p) => p.id !== propertyId);
        setOverview({ ...overview, properties: nextProps });
        onPropertiesUpdated(nextProps);
      }
      setFeedback('Property listing removed.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to delete property.'
      );
    }
  }

  async function handleToggleAgent(
    agentId: string,
    patch: { verifiedAgent?: boolean; subscriptionStatus?: SubscriptionStatus }
  ) {
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ agent: UserPublic }>(
        `/api/admin/agents/${agentId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      await loadOverview();
      setFeedback(`Updated agent status for ${res.agent.name}.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update agent.'
      );
    }
  }

  async function handleReviewPayment(
    paymentId: string,
    status: 'paid' | 'rejected'
  ) {
    setFeedback(null);
    setErrorMsg(null);
    try {
      await apiRequest(`/api/admin/payments/${paymentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadOverview();
      setFeedback(
        status === 'paid'
          ? 'Payment verified and activated.'
          : 'Payment transfer marked declined.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update payment.'
      );
    }
  }

  if (!isAdmin) {
    return (
      <section className="max-w-lg mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-[#0F5132]/10 text-[#0F5132] flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" />
          </div>

          {statusLoading ? (
            <p className="text-sm text-stone-500">Checking admin access...</p>
          ) : (
            <>
              <h2 className="text-2xl font-semibold text-stone-900">
                {adminStatus.envPasscodeConfigured
                  ? 'Admin Passcode Sign-In'
                  : !adminStatus.hasAdmin
                    ? 'Claim HOMEHUBS Admin Access'
                    : 'Admin Console Sign-In'}
              </h2>
              <p className="text-xs text-stone-600 mt-1.5 leading-relaxed">
                {adminStatus.envPasscodeConfigured
                  ? 'Enter your configured server admin passcode to manage app content, listings, agents, and payments.'
                  : !adminStatus.hasAdmin
                    ? 'Set up the primary administrator account once. After claiming, this setup locks automatically.'
                    : 'Sign in with your administrator email and password to manage HOMEHUBS.'}
              </p>

              <form onSubmit={handleAdminAuthSubmit} className="mt-5 space-y-3.5">
                {!adminStatus.envPasscodeConfigured && !adminStatus.hasAdmin && (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Administrator Name
                    </label>
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                    />
                  </div>
                )}

                {adminStatus.envPasscodeConfigured ? (
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Admin Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={authPasscode}
                      onChange={(e) => setAuthPasscode(e.target.value)}
                      placeholder="Enter ADMIN_PASSCODE"
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Admin Email
                      </label>
                      <input
                        type="email"
                        required
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                      />
                    </div>
                  </>
                )}

                {authError && (
                  <p
                    role="alert"
                    className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                  >
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-50 rounded-lg transition-colors"
                >
                  {authBusy
                    ? 'Verifying...'
                    : !adminStatus.hasAdmin && !adminStatus.envPasscodeConfigured
                      ? 'Create & Lock Admin Account'
                      : 'Access Admin Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </section>
    );
  }

  const totalPaidNgn = (overview?.payments || [])
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amountNgn, 0);
  const pendingTransfersCount = (overview?.payments || []).filter(
    (p) => p.status === 'pending_verification'
  ).length;
  const boostedCount = (overview?.properties || []).filter(
    (p) => p.isBoosted
  ).length;

  return (
    <section className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#0F5132]">
            HOMEHUBS Administrator Console
          </p>
          <h2 className="text-3xl font-semibold text-stone-900 mt-1">
            Manual App Updates, Listings & Payments
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg">
          {(
            [
              { id: 'config', label: 'App Content & Pricing' },
              {
                id: 'properties',
                label: `Properties (${overview?.properties.length || 0})`,
              },
              {
                id: 'agents',
                label: `Agents (${overview?.agents.length || 0})`,
              },
              {
                id: 'payments',
                label: `Payments (${overview?.payments.length || 0})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                section === tab.id
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Live Properties</p>
          <p className="text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {overview?.properties.length || 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Boosted Listings</p>
          <p className="text-2xl font-semibold text-amber-700 tabular-nums mt-1">
            {boostedCount}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Registered Agents</p>
          <p className="text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {overview?.agents.length || 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4">
          <p className="text-xs text-stone-500">Pending Transfers</p>
          <p className="text-2xl font-semibold text-stone-900 tabular-nums mt-1">
            {pendingTransfersCount}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-stone-200 p-4 col-span-2 md:col-span-1">
          <p className="text-xs text-stone-500">Verified Revenue</p>
          <p className="text-2xl font-semibold text-[#0F5132] tabular-nums mt-1">
            {formatNaira(totalPaidNgn)}
          </p>
        </div>
      </div>

      {feedback && (
        <div className="bg-[#0F5132]/8 border border-[#0F5132]/25 text-[#0F5132] text-xs font-medium px-4 py-2.5 rounded-lg">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium px-4 py-2.5 rounded-lg"
        >
          {errorMsg}
        </div>
      )}

      {loadingOverview && !overview ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-sm text-stone-500">
          Loading admin records...
        </div>
      ) : (
        <>
          {/* Section 1: Manual App Update & Edit + Payment Settings */}
          {section === 'config' && configDraft && (
            <form onSubmit={handleSaveConfig} className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Marketplace Editorial & Hero Update */}
                <div className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-stone-900">
                      Marketplace Copy & Announcement Banner
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Changes publish immediately to the HOMEHUBS storefront.
                    </p>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-stone-200 space-y-2.5">
                    <label className="flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={configDraft.announcementEnabled}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            announcementEnabled: e.target.checked,
                          })
                        }
                        className="rounded border-stone-300 text-[#0F5132] focus:ring-[#0F5132]"
                      />
                      Show Top Announcement Banner
                    </label>
                    <input
                      type="text"
                      value={configDraft.announcementText}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          announcementText: e.target.value,
                        })
                      }
                      placeholder="e.g. Zero listing fees for verified LASRERA agents this month."
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Hero Eyebrow
                    </label>
                    <input
                      type="text"
                      value={configDraft.heroEyebrow}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          heroEyebrow: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Hero Headline
                    </label>
                    <input
                      type="text"
                      value={configDraft.heroHeadline}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          heroHeadline: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Hero Subheadline
                    </label>
                    <textarea
                      rows={3}
                      value={configDraft.heroSubheadline}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          heroSubheadline: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Support Email
                      </label>
                      <input
                        type="email"
                        value={configDraft.supportEmail}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            supportEmail: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Support Phone
                      </label>
                      <input
                        type="text"
                        value={configDraft.supportPhone}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            supportPhone: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                  </div>
                </div>

                {/* Subscription, Payment Gateways & Bank Account */}
                <div className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-semibold text-stone-900">
                      Subscription & Payment Methods
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Control monthly subscription pricing, active Nigerian
                      payment rails, and transfer bank account details.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Monthly Agent Subscription (₦)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={configDraft.monthlySubscriptionPriceNgn}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            monthlySubscriptionPriceNgn: Number(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Gateway Label
                      </label>
                      <input
                        type="text"
                        value={configDraft.gatewayProviderLabel}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            gatewayProviderLabel: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Monthly Subscription Perks Description
                    </label>
                    <input
                      type="text"
                      value={configDraft.monthlySubscriptionPerks}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          monthlySubscriptionPerks: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1.5">
                      Enabled Checkout Methods
                    </label>
                    <div className="flex flex-wrap gap-3 text-xs">
                      {(
                        [
                          { id: 'card', label: 'Nigerian / Intl Card' },
                          { id: 'bank_transfer', label: 'Bank Transfer' },
                          { id: 'ussd', label: 'USSD (*737# / *894#)' },
                        ] as const
                      ).map((m) => (
                        <label
                          key={m.id}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-stone-200 bg-[#FAF9F6] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={configDraft.enabledPaymentMethods.includes(
                              m.id
                            )}
                            onChange={() => togglePaymentMethod(m.id)}
                            className="rounded border-stone-300 text-[#0F5132]"
                          />
                          <span>{m.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        value={configDraft.bankName}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            bankName: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Account Number
                      </label>
                      <input
                        type="text"
                        value={configDraft.bankAccountNumber}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            bankAccountNumber: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Account Name
                      </label>
                      <input
                        type="text"
                        value={configDraft.bankAccountName}
                        onChange={(e) =>
                          setConfigDraft({
                            ...configDraft,
                            bankAccountName: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Property Boost Tiers */}
              <div className="bg-white rounded-xl border border-stone-200 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-stone-900">
                      Property Boost Pricing Tiers
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Customize boost durations and Naira rates shown to agents.
                    </p>
                  </div>
                  {configDraft.boostTiers.length < 5 && (
                    <button
                      type="button"
                      onClick={addBoostTier}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-[#0F5132]/8 hover:bg-[#0F5132]/15 rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Tier
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {configDraft.boostTiers.map((tier, idx) => (
                    <div
                      key={tier.id}
                      className="p-4 rounded-xl border border-stone-200 bg-[#FAF9F6] space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-stone-700">
                          Tier {idx + 1}
                        </span>
                        {configDraft.boostTiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeBoostTier(idx)}
                            className="text-xs text-rose-700 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        value={tier.label}
                        onChange={(e) =>
                          updateBoostTier(idx, { label: e.target.value })
                        }
                        placeholder="Tier label"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-lg"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-0.5">
                            Days
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={tier.days}
                            onChange={(e) =>
                              updateBoostTier(idx, {
                                days: Number(e.target.value),
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-lg tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-0.5">
                            Price (₦)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={tier.priceNgn}
                            onChange={(e) =>
                              updateBoostTier(idx, {
                                priceNgn: Number(e.target.value),
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-lg tabular-nums"
                          />
                        </div>
                      </div>
                      <input
                        type="text"
                        value={tier.description}
                        onChange={(e) =>
                          updateBoostTier(idx, { description: e.target.value })
                        }
                        placeholder="Short description"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-lg"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-50 rounded-lg transition-colors"
                  >
                    {savingConfig
                      ? 'Publishing Updates...'
                      : 'Save & Publish App Updates'}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Section 2: Properties Moderation & Manual Edit */}
          {section === 'properties' && (
            <div className="space-y-3">
              {!overview || overview.properties.length === 0 ? (
                <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-sm text-stone-500">
                  No property listings have been posted yet.
                </div>
              ) : (
                overview.properties.map((p) => {
                  const isEditing = editingPropertyId === p.id && propDraft;
                  return (
                    <div
                      key={p.id}
                      className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 space-y-3"
                    >
                      {isEditing && propDraft ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-stone-700 mb-1">
                                Title
                              </label>
                              <input
                                type="text"
                                value={propDraft.title}
                                onChange={(e) =>
                                  setPropDraft({
                                    ...propDraft,
                                    title: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 text-sm border border-stone-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-stone-700 mb-1">
                                Price (₦)
                              </label>
                              <input
                                type="number"
                                value={propDraft.priceNgn}
                                onChange={(e) =>
                                  setPropDraft({
                                    ...propDraft,
                                    priceNgn: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 text-sm border border-stone-200 rounded-lg tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-stone-700 mb-1">
                                Status
                              </label>
                              <select
                                value={propDraft.status}
                                onChange={(e) =>
                                  setPropDraft({
                                    ...propDraft,
                                    status: e.target.value as PropertyStatus,
                                  })
                                }
                                className="w-full px-3 py-1.5 text-sm border border-stone-200 rounded-lg bg-white"
                              >
                                <option value="available">Available</option>
                                <option value="under_offer">Under Offer</option>
                                <option value="closed">Closed</option>
                              </select>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-stone-700 mb-1">
                                City
                              </label>
                              <input
                                type="text"
                                value={propDraft.city}
                                onChange={(e) =>
                                  setPropDraft({
                                    ...propDraft,
                                    city: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 text-sm border border-stone-200 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-stone-700 mb-1">
                                Neighborhood
                              </label>
                              <input
                                type="text"
                                value={propDraft.neighborhood}
                                onChange={(e) =>
                                  setPropDraft({
                                    ...propDraft,
                                    neighborhood: e.target.value,
                                  })
                                }
                                className="w-full px-3 py-1.5 text-sm border border-stone-200 rounded-lg"
                              />
                            </div>
                            <div className="flex items-end pb-1.5">
                              <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-800 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={propDraft.isBoosted}
                                  onChange={(e) =>
                                    setPropDraft({
                                      ...propDraft,
                                      isBoosted: e.target.checked,
                                    })
                                  }
                                  className="rounded border-stone-300 text-[#0F5132]"
                                />
                                Featured / Boosted Listing
                              </label>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPropertyId(null);
                                setPropDraft(null);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg"
                            >
                              <X className="w-3.5 h-3.5" />
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void savePropertyEdit(p.id)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F5132] rounded-lg"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Save Edit
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 text-xs text-stone-500">
                              <span>
                                {p.neighborhood}, {p.city}
                              </span>
                              <span>·</span>
                              <span className="capitalize">
                                {p.status.replace('_', ' ')}
                              </span>
                              {p.isBoosted && (
                                <>
                                  <span>·</span>
                                  <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                                    <Sparkles className="w-3 h-3" />
                                    Boosted
                                  </span>
                                </>
                              )}
                            </div>
                            <h4 className="text-base font-semibold text-stone-900 truncate">
                              {p.title}
                            </h4>
                            <p className="text-xs text-stone-600 tabular-nums">
                              <strong className="text-[#0F5132]">
                                {formatNaira(p.priceNgn, p.pricePeriod)}
                              </strong>{' '}
                              · Agent: {p.agentName} ({p.agentAgency})
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditProperty(p)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleAdminDeleteProperty(p.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Section 3: Agents & Monthly Subscriptions */}
          {section === 'agents' && (
            <div className="space-y-3">
              {!overview || overview.agents.length === 0 ? (
                <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-sm text-stone-500">
                  No agents have registered yet.
                </div>
              ) : (
                overview.agents.map((agent) => (
                  <div
                    key={agent.id}
                    className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-base font-semibold text-stone-900">
                          {agent.name}
                        </h4>
                        {agent.verifiedAgent && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-stone-600">
                        {agent.agencyName} · {agent.email} · {agent.phone}
                      </p>
                      <p className="text-xs text-stone-500 tabular-nums">
                        {agent.activeListingsCount} active listings · Plan:{' '}
                        <span className="font-medium text-stone-800 capitalize">
                          {agent.subscriptionStatus || 'inactive'}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleAgent(agent.id, {
                            verifiedAgent: !agent.verifiedAgent,
                          })
                        }
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          agent.verifiedAgent
                            ? 'border-stone-200 text-stone-700 hover:bg-stone-100'
                            : 'border-[#0F5132] bg-[#0F5132] text-white'
                        }`}
                      >
                        {agent.verifiedAgent
                          ? 'Revoke Verified'
                          : 'Verify Agent'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleToggleAgent(agent.id, {
                            subscriptionStatus:
                              agent.subscriptionStatus === 'active'
                                ? 'inactive'
                                : 'active',
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                      >
                        {agent.subscriptionStatus === 'active'
                          ? 'Pause Subscription'
                          : 'Activate Subscription'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Section 4: Payments & Transfer Approvals */}
          {section === 'payments' && (
            <div className="space-y-3">
              {!overview || overview.payments.length === 0 ? (
                <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-sm text-stone-500">
                  No subscription or property boost transactions recorded yet.
                </div>
              ) : (
                overview.payments.map((pay) => (
                  <div
                    key={pay.id}
                    className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 tabular-nums">
                        <span className="font-mono font-semibold text-stone-900">
                          {pay.reference}
                        </span>
                        <span>·</span>
                        <span className="uppercase">
                          {pay.method.replace('_', ' ')}
                        </span>
                        {pay.maskedCardLast4 && (
                          <span>(•••• {pay.maskedCardLast4})</span>
                        )}
                        <span>·</span>
                        <span>{formatDateTime(pay.createdAt)}</span>
                      </div>
                      <h4 className="text-sm font-semibold text-stone-900">
                        {pay.kind === 'subscription'
                          ? 'Monthly Agent Subscription'
                          : `Property Boost · ${pay.propertyTitle || pay.propertyId}`}
                      </h4>
                      <p className="text-xs text-stone-600">
                        {pay.userName} ({pay.userEmail})
                        {pay.payerNote ? ` · Transfer Note: ${pay.payerNote}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-base font-semibold text-stone-900 tabular-nums">
                          {formatNaira(pay.amountNgn)}
                        </p>
                        <p
                          className={`text-xs font-medium ${
                            pay.status === 'paid'
                              ? 'text-[#0F5132]'
                              : pay.status === 'pending_verification'
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {pay.status === 'paid'
                            ? 'Paid & Active'
                            : pay.status === 'pending_verification'
                              ? 'Awaiting Approval'
                              : 'Declined'}
                        </p>
                      </div>

                      {pay.status === 'pending_verification' && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void handleReviewPayment(pay.id, 'paid')
                            }
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg"
                          >
                            Approve & Activate
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleReviewPayment(pay.id, 'rejected')
                            }
                            className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
