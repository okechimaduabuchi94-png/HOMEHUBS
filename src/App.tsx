import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  CreditCard,
  LogOut,
  Map as MapIcon,
  LayoutGrid,
  Plus,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  AgentSummary,
  AppConfig,
  ChatMessage,
  InspectionBooking,
  PaymentKind,
  Property,
  PropertyPurpose,
  PropertyStatus,
  UserPublic,
  UserRole,
} from './types';
import { apiRequest, getAuthToken, setAuthToken } from './utils/api';
import { formatNaira, NIGERIAN_CITY_COORDS } from './utils/format';
import { AdminDashboard } from './components/AdminDashboard';
import { AgentsDirectory } from './components/AgentsDirectory';
import { AuthModal } from './components/AuthModal';
import { GoogleMapsView } from './components/GoogleMapsView';
import { InspectionsPanel } from './components/InspectionsPanel';
import { MessagesPanel } from './components/MessagesPanel';
import { PaymentModal } from './components/PaymentModal';
import { PlacesSearchInput } from './components/PlacesSearchInput';
import { PostPropertyModal } from './components/PostPropertyModal';
import { PropertyCard } from './components/PropertyCard';
import { PropertyDetailModal } from './components/PropertyDetailModal';
import { PropertyImage } from './components/PropertyImage';

type ActiveTab = 'listings' | 'agents' | 'inspections' | 'messages' | 'admin';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

const FALLBACK_CONFIG: AppConfig = {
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
      description: 'Highlighted map pin and top placement across city filters.',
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

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('listings');
  const [appConfig, setAppConfig] = useState<AppConfig>(FALLBACK_CONFIG);
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [inspections, setInspections] = useState<InspectionBooking[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingUserData, setLoadingUserData] = useState(false);

  // Filters & Map state
  const [cityFilter, setCityFilter] = useState<string>('All');
  const [purposeFilter, setPurposeFilter] = useState<'all' | PropertyPurpose>(
    'all'
  );
  const [agentFilterId, setAgentFilterId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'split' | 'grid' | 'map'>('split');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(
    null
  );
  const [focusCoords, setFocusCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // Modals & Deep Links
  const [detailProperty, setDetailProperty] = useState<Property | null>(null);
  const [showPostModal, setShowPostModal] = useState(false);
  const [authModalConfig, setAuthModalConfig] = useState<{
    mode: 'login' | 'register';
    role: UserRole;
  } | null>(null);
  const [paymentModalConfig, setPaymentModalConfig] = useState<{
    mode: PaymentKind;
    property?: Property | null;
  } | null>(null);
  const [activeChatRecipientId, setActiveChatRecipientId] = useState<
    string | null
  >(null);
  const [activeChatPropertyId, setActiveChatPropertyId] = useState<
    string | null
  >(null);

  // Google Maps Case A Quota Defense Banner State
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const loadUserWorkspace = useCallback(async (user: UserPublic | null) => {
    if (!user) {
      setInspections([]);
      setMessages([]);
      return;
    }
    setLoadingUserData(true);
    try {
      const [inspRes, msgRes] = await Promise.all([
        apiRequest<{ inspections: InspectionBooking[] }>('/api/inspections'),
        apiRequest<{ messages: ChatMessage[] }>('/api/messages'),
      ]);
      setInspections(inspRes.inspections);
      setMessages(msgRes.messages);
    } catch (err) {
      console.error('Failed to load user workspace:', err);
    } finally {
      setLoadingUserData(false);
    }
  }, []);

  const refreshMarketplace = useCallback(async () => {
    const [configRes, propsRes, agentsRes] = await Promise.all([
      apiRequest<{ config: AppConfig }>('/api/config'),
      apiRequest<{ properties: Property[] }>('/api/properties'),
      apiRequest<{ agents: AgentSummary[] }>('/api/agents'),
    ]);
    setAppConfig(configRes.config);
    setProperties(propsRes.properties);
    setAgents(agentsRes.agents);
  }, []);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      setLoadingInitial(true);
      try {
        const [configRes, propsRes, agentsRes] = await Promise.all([
          apiRequest<{ config: AppConfig }>('/api/config'),
          apiRequest<{ properties: Property[] }>('/api/properties'),
          apiRequest<{ agents: AgentSummary[] }>('/api/agents'),
        ]);
        if (!active) return;
        setAppConfig(configRes.config);
        setProperties(propsRes.properties);
        setAgents(agentsRes.agents);

        if (getAuthToken()) {
          const meRes = await apiRequest<{ user: UserPublic | null }>(
            '/api/auth/me'
          );
          if (!active) return;
          if (meRes.user) {
            setCurrentUser(meRes.user);
            await loadUserWorkspace(meRes.user);
          } else {
            setAuthToken(null);
          }
        }
      } catch (err) {
        console.error('Bootstrap failed:', err);
      } finally {
        if (active) setLoadingInitial(false);
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, [loadUserWorkspace]);

  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      if (cityFilter !== 'All' && p.city !== cityFilter) return false;
      if (purposeFilter !== 'all' && p.purpose !== purposeFilter) return false;
      if (agentFilterId && p.agentId !== agentFilterId) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${p.title} ${p.neighborhood} ${p.city} ${p.address} ${p.agentName} ${p.agentAgency}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [properties, cityFilter, purposeFilter, agentFilterId, searchQuery]);

  const handleCitySelect = (city: string) => {
    setCityFilter(city);
    if (city !== 'All' && NIGERIAN_CITY_COORDS[city]) {
      setFocusCoords({
        lat: NIGERIAN_CITY_COORDS[city].lat,
        lng: NIGERIAN_CITY_COORDS[city].lng,
      });
    } else {
      setFocusCoords(null);
    }
  };

  const handleConnectAgent = (agentId: string, property?: Property) => {
    setDetailProperty(null);
    setActiveChatRecipientId(agentId);
    setActiveChatPropertyId(property?.id || null);
    if (!currentUser) {
      setAuthModalConfig({ mode: 'login', role: 'client' });
    } else {
      setActiveTab('messages');
    }
  };

  const handleDeleteProperty = async (propertyId: string) => {
    try {
      await apiRequest(`/api/properties/${propertyId}`, { method: 'DELETE' });
      setProperties((prev) => prev.filter((p) => p.id !== propertyId));
      const agentsRes = await apiRequest<{ agents: AgentSummary[] }>(
        '/api/agents'
      );
      setAgents(agentsRes.agents);
    } catch (err) {
      console.error('Delete property failed:', err);
    }
  };

  const handleUpdatePropertyStatus = async (
    propertyId: string,
    status: PropertyStatus
  ) => {
    try {
      const res = await apiRequest<{ property: Property }>(
        `/api/properties/${propertyId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        }
      );
      setProperties((prev) =>
        prev.map((p) => (p.id === propertyId ? res.property : p))
      );
    } catch (err) {
      console.error('Update property status failed:', err);
    }
  };

  const handlePrimaryTopCta = () => {
    if (!currentUser) {
      setAuthModalConfig({ mode: 'login', role: 'agent' });
      return;
    }
    if (currentUser.role === 'agent' || currentUser.role === 'admin') {
      setShowPostModal(true);
      return;
    }
    setActiveTab('inspections');
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setInspections([]);
    setMessages([]);
    if (activeTab === 'admin') {
      setActiveTab('listings');
    }
  };

  const pendingInspectionsCount = inspections.filter(
    (i) => i.status === 'pending'
  ).length;

  const activeAgentFilter = agentFilterId
    ? agents.find((a) => a.id === agentFilterId)
    : null;

  const heroFeaturedProperty = properties[0] || null;

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="en"
      region="NG"
      libraries={['places', 'marker']}
    >
      <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-stone-900">
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner,
              visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Admin-controlled slim announcement bar */}
        {appConfig.announcementEnabled &&
          appConfig.announcementText.trim().length > 0 && (
            <div className="bg-[#0F5132] text-white px-4 py-2 text-xs text-center font-medium">
              {appConfig.announcementText}
            </div>
          )}

        {/* Strict 3-Zone Top Bar Contract */}
        <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-stone-200">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single-element Brand Wordmark */}
            <button
              type="button"
              onClick={() => setActiveTab('listings')}
              className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-stone-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132] rounded"
            >
              {appConfig.appName || 'HOMEHUBS'}
            </button>

            {/* Zone 2: 5 Single-line Navigation Links */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              <button
                type="button"
                onClick={() => setActiveTab('listings')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === 'listings'
                    ? 'text-stone-900 border-[#0F5132]'
                    : 'text-stone-600 border-transparent hover:text-stone-900'
                }`}
              >
                Listings
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('agents')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === 'agents'
                    ? 'text-stone-900 border-[#0F5132]'
                    : 'text-stone-600 border-transparent hover:text-stone-900'
                }`}
              >
                Agents
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('inspections')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === 'inspections'
                    ? 'text-stone-900 border-[#0F5132]'
                    : 'text-stone-600 border-transparent hover:text-stone-900'
                }`}
              >
                Inspections
                {pendingInspectionsCount > 0
                  ? ` (${pendingInspectionsCount})`
                  : ''}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('messages')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === 'messages'
                    ? 'text-stone-900 border-[#0F5132]'
                    : 'text-stone-600 border-transparent hover:text-stone-900'
                }`}
              >
                Messages
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === 'admin'
                    ? 'text-stone-900 border-[#0F5132]'
                    : 'text-stone-600 border-transparent hover:text-stone-900'
                }`}
              >
                Admin
              </button>
            </nav>

            {/* Zone 3: 1 Primary Action */}
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={handlePrimaryTopCta}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {(currentUser?.role === 'agent' ||
                  currentUser?.role === 'admin') && (
                  <Plus className="w-4 h-4" />
                )}
                {!currentUser
                  ? 'Sign In'
                  : currentUser.role === 'agent' || currentUser.role === 'admin'
                    ? 'Post Property'
                    : 'My Tours'}
              </button>
            </div>
          </div>

          {/* Mobile Section Bar */}
          <div className="md:hidden border-t border-stone-200/80 px-4 py-2 flex items-center justify-between gap-2 overflow-x-auto">
            {(
              ['listings', 'agents', 'inspections', 'messages', 'admin'] as ActiveTab[]
            ).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap shrink-0 ${
                  activeTab === tab
                    ? 'bg-[#0F5132]/10 text-[#0F5132]'
                    : 'text-stone-600'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </header>

        {/* Sub-Header Session & Role Strip */}
        <div className="bg-[#F3F1EC] border-b border-stone-200/80">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            {currentUser ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-stone-700">
                  <UserCheck className="w-3.5 h-3.5 text-[#0F5132]" />
                  <span>
                    Signed in as{' '}
                    <strong className="text-stone-900">
                      {currentUser.name}
                    </strong>{' '}
                    ·{' '}
                    {currentUser.role === 'admin'
                      ? 'Marketplace Administrator'
                      : currentUser.role === 'agent'
                        ? currentUser.agencyName || 'Agent Account'
                        : 'Buyer / Renter Account'}
                  </span>
                  {currentUser.role === 'agent' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-medium ${
                          currentUser.subscriptionStatus === 'active'
                            ? 'text-[#0F5132]'
                            : currentUser.subscriptionStatus === 'pending'
                              ? 'text-amber-700'
                              : 'text-stone-600'
                        }`}
                      >
                        {currentUser.subscriptionStatus === 'active'
                          ? 'Monthly Plan Active'
                          : currentUser.subscriptionStatus === 'pending'
                            ? 'Plan Pending Verification'
                            : `Monthly Plan (${formatNaira(appConfig.monthlySubscriptionPriceNgn)}/mo)`}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  {currentUser.role === 'agent' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentModalConfig({ mode: 'subscription' })
                        }
                        className="inline-flex items-center gap-1 font-medium text-stone-800 hover:text-[#0F5132] whitespace-nowrap"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        {currentUser.subscriptionStatus === 'active'
                          ? 'Manage Subscription'
                          : 'Subscribe Monthly'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPostModal(true)}
                        className="font-medium text-[#0F5132] hover:underline whitespace-nowrap"
                      >
                        + Publish New Property
                      </button>
                    </>
                  )}
                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('admin')}
                      className="inline-flex items-center gap-1 font-medium text-[#0F5132] hover:underline whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Admin Dashboard
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1 text-stone-600 hover:text-stone-900 whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-stone-600">
                  HOMEHUBS · Lagos, Abuja, Port Harcourt & Ibadan
                </p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setAuthModalConfig({ mode: 'register', role: 'agent' })
                    }
                    className="font-medium text-[#0F5132] hover:underline whitespace-nowrap"
                  >
                    List Properties as an Agent
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAuthModalConfig({ mode: 'login', role: 'client' })
                    }
                    className="font-medium text-stone-800 hover:underline whitespace-nowrap"
                  >
                    Client Sign In
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Main View Router */}
        <main className="flex-1">
          {activeTab === 'listings' && (
            <>
              {/* Architectural Hero Split */}
              <section className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-8 pb-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  <div className="lg:col-span-5 flex flex-col justify-between py-2 space-y-6">
                    <div className="space-y-4">
                      <p className="text-xs font-medium text-[#0F5132]">
                        {appConfig.heroEyebrow}
                      </p>
                      <h1 className="text-4xl sm:text-5xl font-semibold text-stone-900 leading-[1.08] tracking-tight text-balance">
                        {appConfig.heroHeadline}
                      </h1>
                      <p className="text-[15px] text-stone-600 leading-relaxed max-w-md">
                        {appConfig.heroSubheadline}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <PlacesSearchInput
                        value={searchQuery}
                        onChange={(val) => {
                          setSearchQuery(val);
                          if (!val) setFocusCoords(null);
                        }}
                        onPlaceSelect={(place) => {
                          setFocusCoords({ lat: place.lat, lng: place.lng });
                        }}
                        placeholder="Search Ikoyi, Lekki Phase 1, Maitama, Wuse II..."
                      />
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const el = document.getElementById(
                              'marketplace-explorer'
                            );
                            el?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="px-4 py-2.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors whitespace-nowrap tabular-nums"
                        >
                          {properties.length > 0
                            ? `Explore ${properties.length} Live Listings`
                            : 'Explore Marketplace'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('agents')}
                          className="px-4 py-2.5 text-xs font-medium text-stone-800 bg-white border border-stone-200 hover:border-stone-300 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Meet Registered Agents
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-7">
                    <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-stone-200 bg-stone-100">
                      <PropertyImage
                        src={
                          heroFeaturedProperty?.imageUrl ||
                          '/src/assets/images/hero_ikoyi_villa_1797536400077.jpg'
                        }
                        alt={
                          heroFeaturedProperty?.title ||
                          'Contemporary Nigerian architectural residence'
                        }
                        className="w-full h-full lg:h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/75 via-black/35 to-transparent text-white flex flex-wrap items-end justify-between gap-4">
                        {heroFeaturedProperty ? (
                          <>
                            <div>
                              <p className="text-xs text-white/80">
                                {heroFeaturedProperty.neighborhood} ·{' '}
                                {heroFeaturedProperty.city}
                              </p>
                              <p className="text-lg font-semibold mt-0.5">
                                {heroFeaturedProperty.title}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setDetailProperty(heroFeaturedProperty)
                              }
                              className="px-3.5 py-2 text-xs font-medium bg-white text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap"
                            >
                              Inspect Property
                            </button>
                          </>
                        ) : (
                          <>
                            <div>
                              <p className="text-xs text-white/80">
                                Verified Nigerian Property Network
                              </p>
                              <p className="text-lg font-semibold mt-0.5">
                                Ready for Real Agent Listings
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  currentUser?.role === 'agent' ||
                                  currentUser?.role === 'admin'
                                ) {
                                  setShowPostModal(true);
                                } else {
                                  setAuthModalConfig({
                                    mode: 'register',
                                    role: 'agent',
                                  });
                                }
                              }}
                              className="px-3.5 py-2 text-xs font-medium bg-white text-stone-900 hover:bg-stone-100 rounded-lg transition-colors whitespace-nowrap"
                            >
                              Post a Property
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Workspace Filter Toolbar & Split Map + Grid Explorer */}
              <section
                id="marketplace-explorer"
                className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-6"
              >
                <div className="bg-white rounded-xl border border-stone-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg overflow-x-auto">
                      {['All', 'Lagos', 'Abuja', 'Port Harcourt', 'Ibadan'].map(
                        (city) => (
                          <button
                            key={city}
                            type="button"
                            onClick={() => handleCitySelect(city)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              cityFilter === city
                                ? 'bg-white text-stone-900 shadow-sm'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {city}
                          </button>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'sale', label: 'For Sale' },
                          { id: 'rent', label: 'For Rent' },
                          { id: 'shortlet', label: 'Short Let' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPurposeFilter(opt.id)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                            purposeFilter === opt.id
                              ? 'bg-white text-stone-900 shadow-sm'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {activeAgentFilter && (
                      <button
                        type="button"
                        onClick={() => setAgentFilterId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-[#0F5132] bg-[#0F5132]/10 rounded-lg hover:bg-[#0F5132]/15 whitespace-nowrap"
                      >
                        Agent: {activeAgentFilter.name} ×
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3 ml-auto">
                    <span className="text-xs text-stone-500 tabular-nums whitespace-nowrap">
                      {filteredProperties.length}{' '}
                      {filteredProperties.length === 1
                        ? 'property'
                        : 'properties'}
                    </span>

                    <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setViewMode('split')}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          viewMode === 'split'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Split
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('grid')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          viewMode === 'grid'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('map')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          viewMode === 'map'
                            ? 'bg-white text-stone-900 shadow-sm'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        Map
                      </button>
                    </div>
                  </div>
                </div>

                {loadingInitial ? (
                  <div className="bg-white rounded-xl border border-stone-200 p-12 text-center text-sm text-stone-500">
                    Loading Nigerian property listings...
                  </div>
                ) : properties.length === 0 ? (
                  <div className="bg-white rounded-xl border border-stone-200 p-10 sm:p-14 text-center space-y-4">
                    <h2 className="text-2xl font-semibold text-stone-900">
                      No live properties published yet
                    </h2>
                    <p className="text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
                      HOMEHUBS displays only real listings posted by registered
                      Nigerian real estate agents. Register as an agent to
                      publish the first property, or open the Admin console to
                      configure marketplace settings.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                      {currentUser?.role === 'agent' ||
                      currentUser?.role === 'admin' ? (
                        <button
                          type="button"
                          onClick={() => setShowPostModal(true)}
                          className="px-5 py-2.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors"
                        >
                          Publish First Property
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setAuthModalConfig({
                              mode: 'register',
                              role: 'agent',
                            })
                          }
                          className="px-5 py-2.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors"
                        >
                          Register as Agent & Post Property
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setActiveTab('admin')}
                        className="px-5 py-2.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors"
                      >
                        Open Admin Console
                      </button>
                    </div>
                  </div>
                ) : filteredProperties.length === 0 ? (
                  <div className="bg-white rounded-xl border border-stone-200 p-12 text-center space-y-3">
                    <p className="text-base font-medium text-stone-900">
                      No matching properties found
                    </p>
                    <p className="text-sm text-stone-500">
                      Try clearing your city, purpose, or neighborhood filters.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCityFilter('All');
                        setPurposeFilter('all');
                        setAgentFilterId(null);
                        setSearchQuery('');
                        setFocusCoords(null);
                      }}
                      className="px-4 py-2 text-xs font-medium text-white bg-[#0F5132] rounded-lg"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div
                    className={`grid gap-6 ${
                      viewMode === 'split'
                        ? 'grid-cols-1 lg:grid-cols-12 items-start'
                        : 'grid-cols-1'
                    }`}
                  >
                    {viewMode !== 'map' && (
                      <div
                        className={
                          viewMode === 'split'
                            ? 'lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5'
                            : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6'
                        }
                      >
                        {filteredProperties.map((property) => (
                          <PropertyCard
                            key={property.id}
                            property={property}
                            isSelected={selectedPropertyId === property.id}
                            isOwner={currentUser?.id === property.agentId}
                            onSelect={(p) => {
                              setSelectedPropertyId(p.id);
                              setDetailProperty(p);
                            }}
                            onFocusOnMap={(p) => {
                              setSelectedPropertyId(p.id);
                              setFocusCoords({ lat: p.lat, lng: p.lng });
                            }}
                            onDelete={(id) => void handleDeleteProperty(id)}
                            onStatusChange={(id, nextStatus) =>
                              void handleUpdatePropertyStatus(id, nextStatus)
                            }
                            onBoostProperty={(p) =>
                              setPaymentModalConfig({
                                mode: 'property_boost',
                                property: p,
                              })
                            }
                          />
                        ))}
                      </div>
                    )}

                    {viewMode !== 'grid' && (
                      <div
                        className={
                          viewMode === 'split'
                            ? 'lg:col-span-5 lg:sticky lg:top-24'
                            : 'w-full'
                        }
                      >
                        <GoogleMapsView
                          properties={filteredProperties}
                          selectedPropertyId={selectedPropertyId}
                          focusCoords={focusCoords}
                          onSelectProperty={(p) => setSelectedPropertyId(p.id)}
                          onInspectProperty={(p) => setDetailProperty(p)}
                          heightClass={
                            viewMode === 'map'
                              ? 'h-[620px]'
                              : 'h-[480px] lg:h-[620px]'
                          }
                        />
                      </div>
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {activeTab === 'agents' && (
            <AgentsDirectory
              agents={agents}
              currentUser={currentUser}
              onMessageAgent={(agentId) => handleConnectAgent(agentId)}
              onViewAgentListings={(agentId) => {
                setAgentFilterId(agentId);
                setCityFilter('All');
                setPurposeFilter('all');
                setActiveTab('listings');
              }}
              onOpenAuth={(mode, role = 'agent') =>
                setAuthModalConfig({ mode, role })
              }
            />
          )}

          {activeTab === 'inspections' && (
            <InspectionsPanel
              inspections={inspections}
              currentUser={currentUser}
              loading={loadingUserData}
              onUpdateBooking={(updated) => {
                setInspections((prev) =>
                  prev.map((i) => (i.id === updated.id ? updated : i))
                );
              }}
              onMessageUser={(recipientId, propertyId) => {
                setActiveChatRecipientId(recipientId);
                setActiveChatPropertyId(propertyId);
                setActiveTab('messages');
              }}
              onOpenAuth={() =>
                setAuthModalConfig({ mode: 'login', role: 'client' })
              }
              onBrowseListings={() => setActiveTab('listings')}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesPanel
              messages={messages}
              agents={agents}
              properties={properties}
              currentUser={currentUser}
              activeRecipientId={activeChatRecipientId}
              activePropertyContextId={activeChatPropertyId}
              onSelectRecipient={(id) => setActiveChatRecipientId(id)}
              onMessageSent={(msg) => setMessages((prev) => [...prev, msg])}
              onOpenAuth={() =>
                setAuthModalConfig({ mode: 'login', role: 'client' })
              }
            />
          )}

          {activeTab === 'admin' && (
            <AdminDashboard
              currentUser={currentUser}
              onAdminAuthenticated={(adminUser) => {
                setCurrentUser(adminUser);
                void loadUserWorkspace(adminUser);
              }}
              onConfigUpdated={(nextConfig) => setAppConfig(nextConfig)}
              onPropertiesUpdated={(nextProps) => setProperties(nextProps)}
              onAgentsUpdated={(nextAgents) => setAgents(nextAgents)}
            />
          )}
        </main>

        {/* Quiet Editorial Footer */}
        <footer className="border-t border-stone-200 bg-white mt-12">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
            <div>
              <span className="font-display text-base font-semibold text-stone-900">
                {appConfig.appName || 'HOMEHUBS'}
              </span>{' '}
              <span className="ml-2">
                Nigerian Real Estate & Inspection Marketplace ·{' '}
                {appConfig.supportEmail} · {appConfig.supportPhone}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => setActiveTab('listings')}
                className="hover:text-stone-900"
              >
                Properties
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('agents')}
                className="hover:text-stone-900"
              >
                Agents
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('inspections')}
                className="hover:text-stone-900"
              >
                Book Inspection
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="hover:text-stone-900"
              >
                Admin
              </button>
            </div>
          </div>
        </footer>

        {/* Modals */}
        {detailProperty && (
          <PropertyDetailModal
            property={detailProperty}
            currentUser={currentUser}
            onClose={() => setDetailProperty(null)}
            onBookingCreated={(booking) => {
              setInspections((prev) => [booking, ...prev]);
            }}
            onConnectAgent={handleConnectAgent}
          />
        )}

        {showPostModal &&
          (currentUser?.role === 'agent' || currentUser?.role === 'admin') && (
            <PostPropertyModal
              onClose={() => setShowPostModal(false)}
              onPropertyCreated={(newProp) => {
                setProperties((prev) => [newProp, ...prev]);
                setSelectedPropertyId(newProp.id);
                setFocusCoords({ lat: newProp.lat, lng: newProp.lng });
                setActiveTab('listings');
                void refreshMarketplace();
              }}
            />
          )}

        {paymentModalConfig && currentUser && (
          <PaymentModal
            mode={paymentModalConfig.mode}
            appConfig={appConfig}
            currentUser={currentUser}
            property={paymentModalConfig.property}
            onClose={() => setPaymentModalConfig(null)}
            onPaymentCompleted={({ user, property }) => {
              setCurrentUser(user);
              if (property) {
                setProperties((prev) =>
                  prev.map((p) => (p.id === property.id ? property : p))
                );
              }
              void refreshMarketplace();
            }}
          />
        )}

        {authModalConfig && (
          <AuthModal
            initialMode={authModalConfig.mode}
            initialRole={authModalConfig.role}
            onClose={() => setAuthModalConfig(null)}
            onAuthenticated={(user) => {
              setCurrentUser(user);
              void loadUserWorkspace(user);
              void refreshMarketplace();
              if (activeChatRecipientId) {
                setActiveTab('messages');
              }
            }}
          />
        )}
      </div>
    </APIProvider>
  );
}
