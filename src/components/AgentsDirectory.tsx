import { Building2, MessageSquare, Phone, ShieldCheck } from 'lucide-react';
import type { AgentSummary, UserPublic } from '../types';

interface AgentsDirectoryProps {
  agents: AgentSummary[];
  currentUser: UserPublic | null;
  onMessageAgent: (agentId: string) => void;
  onViewAgentListings: (agentId: string) => void;
  onOpenAuth: (mode: 'login' | 'register', role?: 'client' | 'agent') => void;
}

export function AgentsDirectory({
  agents,
  currentUser,
  onMessageAgent,
  onViewAgentListings,
  onOpenAuth,
}: AgentsDirectoryProps) {
  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#0F5132]">
            Verified Nigerian Real Estate Advisors
          </p>
          <h2 className="text-3xl sm:text-4xl font-semibold text-stone-900 mt-1 text-balance">
            Connect directly with accredited property agents
          </h2>
          <p className="text-sm text-stone-600 mt-2 leading-relaxed">
            Every advisor listed on HOMEHUBS carries state or national registry
            credentials (LASRERA / REDAN) and coordinates in-person or live
            video inspections across Lagos, Abuja, Port Harcourt, and Ibadan.
          </p>
        </div>

        {!currentUser && (
          <button
            type="button"
            onClick={() => onOpenAuth('register', 'agent')}
            className="px-4 py-2.5 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Join as an Agent
          </button>
        )}
      </div>

      {agents.length === 0 ? (
        <div className="bg-white rounded-xl border border-stone-200 p-10 text-center text-sm text-stone-500">
          No registered agents found yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {agents.map((agent) => {
            const isSelf = currentUser?.id === agent.id;
            return (
              <article
                key={agent.id}
                className="bg-white rounded-xl border border-stone-200 p-6 flex flex-col justify-between gap-5 hover:border-stone-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold text-stone-900">
                        {agent.name}
                      </h3>
                      <p className="text-xs font-medium text-[#0F5132] mt-0.5">
                        {agent.agencyName}
                      </p>
                    </div>
                    {agent.verifiedAgent && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#0F5132]"
                        title="Verified Agent"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Verified
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-stone-500 space-y-1">
                    <p>
                      {agent.city || 'Lagos'} ·{' '}
                      <span className="font-mono text-stone-700">
                        {agent.licenseRef || 'Accredited'}
                      </span>
                    </p>
                    {agent.neighborhoods && agent.neighborhoods.length > 0 && (
                      <p className="text-stone-600">
                        Covers: {agent.neighborhoods.join(' · ')}
                      </p>
                    )}
                  </div>

                  <p className="text-sm text-stone-600 leading-relaxed">
                    {agent.bio}
                  </p>
                </div>

                <div className="pt-4 border-t border-stone-100 space-y-3">
                  <div className="flex items-center justify-between text-xs text-stone-600 tabular-nums">
                    <span className="inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-stone-400" />
                      {agent.activeListingsCount}{' '}
                      {agent.activeListingsCount === 1
                        ? 'Active Listing'
                        : 'Active Listings'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-stone-400" />
                      {agent.phone}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => onViewAgentListings(agent.id)}
                      className="py-2 px-3 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      View Properties
                    </button>
                    <button
                      type="button"
                      disabled={isSelf}
                      onClick={() => onMessageAgent(agent.id)}
                      className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {isSelf ? 'Your Profile' : 'Message'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
