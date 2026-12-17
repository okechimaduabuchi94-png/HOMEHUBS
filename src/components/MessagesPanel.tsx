import { useMemo, useState, type FormEvent } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import type {
  AgentSummary,
  ChatMessage,
  Property,
  UserPublic,
} from '../types';
import { apiRequest } from '../utils/api';
import { formatDateTime } from '../utils/format';

interface MessagesPanelProps {
  messages: ChatMessage[];
  agents: AgentSummary[];
  properties: Property[];
  currentUser: UserPublic | null;
  activeRecipientId: string | null;
  activePropertyContextId: string | null;
  onSelectRecipient: (recipientId: string) => void;
  onMessageSent: (msg: ChatMessage) => void;
  onOpenAuth: () => void;
}

interface ThreadSummary {
  otherUserId: string;
  otherUserName: string;
  lastMessage?: ChatMessage;
  messages: ChatMessage[];
}

export function MessagesPanel({
  messages,
  agents,
  properties,
  currentUser,
  activeRecipientId,
  activePropertyContextId,
  onSelectRecipient,
  onMessageSent,
  onOpenAuth,
}: MessagesPanelProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const threads = useMemo(() => {
    if (!currentUser) return [];
    const byOther: Record<string, ThreadSummary> = {};

    for (const msg of messages) {
      const isSender = msg.senderId === currentUser.id;
      const otherId = isSender ? msg.recipientId : msg.senderId;
      const otherName = isSender ? msg.recipientName : msg.senderName;
      if (!byOther[otherId]) {
        byOther[otherId] = {
          otherUserId: otherId,
          otherUserName: otherName,
          messages: [],
        };
      }
      byOther[otherId].messages.push(msg);
      byOther[otherId].lastMessage = msg;
    }

    if (activeRecipientId && !byOther[activeRecipientId]) {
      const agent = agents.find((a) => a.id === activeRecipientId);
      byOther[activeRecipientId] = {
        otherUserId: activeRecipientId,
        otherUserName: agent?.name || 'Real Estate Advisor',
        messages: [],
      };
    }

    return Object.values(byOther).sort((a, b) => {
      const ta = a.lastMessage
        ? new Date(a.lastMessage.createdAt).getTime()
        : Date.now();
      const tb = b.lastMessage
        ? new Date(b.lastMessage.createdAt).getTime()
        : Date.now();
      return tb - ta;
    });
  }, [currentUser, messages, activeRecipientId, agents]);

  const selectedId =
    activeRecipientId || (threads.length > 0 ? threads[0].otherUserId : null);
  const activeThread = threads.find((t) => t.otherUserId === selectedId) || null;
  const contextProperty = activePropertyContextId
    ? properties.find((p) => p.id === activePropertyContextId)
    : undefined;

  if (!currentUser) {
    return (
      <section className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 text-center">
        <div className="bg-white rounded-2xl border border-stone-200 p-10 space-y-4">
          <MessageSquare
            className="w-9 h-9 text-[#0F5132] mx-auto"
            strokeWidth={1.5}
          />
          <h2 className="text-2xl font-semibold text-stone-900">
            Direct Client & Agent Conversations
          </h2>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            Sign in to ask Nigerian agents about Certificate of Occupancy
            documents, negotiate terms, or coordinate inspection directions.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] rounded-lg transition-colors"
            >
              Sign In to Message
            </button>
          </div>
        </div>
      </section>
    );
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setError(null);
    setSending(true);
    try {
      const res = await apiRequest<{ message: ChatMessage }>('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: selectedId,
          propertyId: activePropertyContextId || undefined,
          body: draft.trim(),
        }),
      });
      onMessageSent(res.message);
      setDraft('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not send message.'
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8">
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[560px]">
        {/* Left Thread List */}
        <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-stone-200 bg-[#FAF9F6] flex flex-col">
          <div className="p-4 border-b border-stone-200">
            <h2 className="text-lg font-semibold text-stone-900">Messages</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Direct conversations with agents & clients
            </p>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-stone-200/70">
            {threads.length === 0 ? (
              <div className="p-5 text-xs text-stone-500">
                No conversations yet. Select any agent in the Agents directory or
                on a property listing to start chatting.
              </div>
            ) : (
              threads.map((thread) => {
                const isActive = thread.otherUserId === selectedId;
                return (
                  <button
                    key={thread.otherUserId}
                    type="button"
                    onClick={() => onSelectRecipient(thread.otherUserId)}
                    className={`w-full text-left p-4 transition-colors ${
                      isActive ? 'bg-white' : 'hover:bg-white/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-stone-900 truncate">
                        {thread.otherUserName}
                      </span>
                      {thread.lastMessage && (
                        <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                          {formatDateTime(thread.lastMessage.createdAt)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-500 truncate mt-1">
                      {thread.lastMessage
                        ? thread.lastMessage.body
                        : 'Start a new conversation'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Conversation Thread */}
        <div className="md:col-span-8 flex flex-col">
          {activeThread ? (
            <>
              <div className="p-4 border-b border-stone-200 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-stone-900">
                    {activeThread.otherUserName}
                  </h3>
                  {contextProperty && (
                    <p className="text-xs text-[#0F5132] truncate">
                      Regarding: {contextProperty.title}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[400px] bg-white">
                {activeThread.messages.length === 0 ? (
                  <div className="text-center py-12 text-xs text-stone-500">
                    Write your first message below to connect with{' '}
                    {activeThread.otherUserName}.
                  </div>
                ) : (
                  activeThread.messages.map((msg) => {
                    const isMine = msg.senderId === currentUser.id;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMine ? 'items-end' : 'items-start'
                        }`}
                      >
                        {msg.propertyTitle && (
                          <span className="text-[11px] text-stone-400 mb-1">
                            Re: {msg.propertyTitle}
                          </span>
                        )}
                        <div
                          className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                            isMine
                              ? 'bg-[#0F5132] text-white'
                              : 'bg-stone-100 text-stone-900'
                          }`}
                        >
                          {msg.body}
                        </div>
                        <span className="text-[11px] text-stone-400 mt-1 tabular-nums">
                          {formatDateTime(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="p-4 border-t border-stone-200 bg-[#FAF9F6] space-y-2"
              >
                {error && (
                  <p role="alert" className="text-xs text-rose-700">
                    {error}
                  </p>
                )}
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activeThread.otherUserName}...`}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F5132]/25 focus:border-[#0F5132]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0A3622] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-sm text-stone-500">
              Select a conversation or message an agent from any property card.
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
