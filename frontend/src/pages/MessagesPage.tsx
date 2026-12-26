import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  CaretDown,
  NotePencil,
  MagnifyingGlass,
  PaperPlaneTilt,
  ArrowLeft,
  Phone,
  VideoCamera,
  Info,
} from '@phosphor-icons/react';
import { setUnreadMessages } from '@/store/uiSlice';
import { FeatureFlag } from '@/lib/featureFlags';
import { apiFetch } from '@/lib/apiClient';
import type { AppDispatch, RootState } from '@/store';
import type { ChatThread, DirectMessage, UserSummary } from '@/types/social';

export const MessagesPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const onlineUserIds = useSelector((s: RootState) => s.ui.onlineUserIds);
  const typingThreadIds = useSelector((s: RootState) => s.ui.typingThreadIds);

  const currentUser = useSelector((s: RootState) => s.ui.currentUser);
  const [me, setMe] = useState<Pick<UserSummary, 'id' | 'username' | 'fullName' | 'avatarUrl'> | null>(
    currentUser
  );
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showRequests, setShowRequests] = useState(false);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      apiFetch<{ user: UserSummary }>('/api/auth/me'),
      apiFetch<{ conversations: ChatThread[] }>('/api/conversations'),
    ])
      .then(([meRes, convRes]) => {
        if (cancelled) return;
        if (meRes.user) setMe(meRes.user);
        setThreads(convRes.conversations ?? []);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.participant.fullName.toLowerCase().includes(q) ||
        t.participant.username.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const activeThread = threads.find((t) => t.id === activeId) ?? null;
  const isTyping = activeThread ? typingThreadIds.includes(activeThread.id) : false;

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    void apiFetch<{ messages: DirectMessage[] }>(`/api/conversations/${activeId}/messages`)
      .then((res) => {
        if (cancelled) return;
        setThreads((prev) =>
          prev.map((t) => (t.id === activeId ? { ...t, messages: res.messages ?? [] } : t))
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const handleSelectThread = (id: string) => {
    setActiveId(id);
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unreadCount: 0 } : t)));
    dispatch(setUnreadMessages(0));
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    setDraft('');

    const optimisticMsg: DirectMessage = {
      id: `dm-${Date.now()}`,
      threadId: activeThread.id,
      senderId: me?.id ?? '',
      text: trimmed,
      createdAt: 'Just now',
      status: 'sent',
    };

    setThreads((prev) =>
      prev.map((t) =>
        t.id === activeThread.id
          ? {
              ...t,
              lastMessage: trimmed,
              updatedAt: 'Just now',
              messages: [...t.messages, optimisticMsg],
            }
          : t
      )
    );

    void apiFetch(`/api/conversations/${activeThread.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ text: trimmed }),
    }).catch(() => undefined);
  };

  return (
    <div className="flex h-[calc(100dvh-7.5rem)] md:h-dvh w-full bg-[var(--sw-bg)]">
      {/* Left Inbox Pane */}
      <section
        className={`${
          activeThread ? 'hidden md:flex' : 'flex'
        } w-full md:w-[360px] lg:w-[390px] shrink-0 flex-col border-e border-[var(--sw-border)] bg-[var(--sw-bg)]`}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <button
            type="button"
            className="flex items-center gap-1.5 text-lg font-bold tracking-tight text-[var(--sw-text)]"
          >
            <span>{me?.username ?? 'Messages'}</span>
            <CaretDown size={16} weight="bold" />
          </button>
          <button
            type="button"
            onClick={() => threads[0] && handleSelectThread(threads[0].id)}
            aria-label="New message"
            className="rounded-lg p-1.5 text-[var(--sw-text)] transition-colors hover:bg-[var(--sw-surface-hover)]"
          >
            <NotePencil size={22} weight="regular" />
          </button>
        </div>

        <div className="px-5 pb-4">
          <div className="relative">
            <MagnifyingGlass
              size={16}
              weight="regular"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--sw-text-muted)]"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="w-full rounded-xl bg-[var(--sw-surface-hover)] py-2 ps-10 pe-4 text-sm text-[var(--sw-text)] placeholder:text-[var(--sw-text-muted)] outline-none focus:ring-1 focus:ring-[var(--sw-border)]"
            />
          </div>
        </div>

        <div className="flex items-center justify-between px-5 pt-1 pb-2">
          <h2 className="text-sm font-bold text-[var(--sw-text)]">Messages</h2>
          <button
            type="button"
            onClick={() => setShowRequests((r) => !r)}
            className={`text-sm font-semibold transition-colors ${
              showRequests ? 'text-[var(--sw-accent)]' : 'text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
            }`}
          >
            {showRequests ? 'Primary' : 'Requests'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {loading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="swaya-shimmer h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <div className="px-4 py-8 text-center text-xs text-[var(--sw-like)]">
              Failed to load conversations: {error}
            </div>
          ) : showRequests ? (
            <div className="px-4 py-10 text-center text-xs text-[var(--sw-text-secondary)]">
              No pending message requests.
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[var(--sw-text-secondary)]">
              No conversations yet.
            </div>
          ) : (
            filteredThreads.map((thread) => {
              const online = thread.participant.isOnline || onlineUserIds.includes(thread.participant.id);
              const isSelected = thread.id === activeId;
              const hasUnread = thread.unreadCount > 0;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => handleSelectThread(thread.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-start transition-colors hover:bg-[var(--sw-surface-hover)]/70 ${
                    isSelected ? 'bg-[var(--sw-surface-hover)]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <img
                        src={thread.participant.avatarUrl}
                        alt={thread.participant.username}
                        className="h-13 w-13 rounded-full object-cover"
                      />
                      {online && (
                        <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full border-2 border-[var(--sw-bg)] bg-[var(--sw-online)]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm ${
                          hasUnread ? 'font-bold text-[var(--sw-text)]' : 'font-medium text-[var(--sw-text)]'
                        }`}
                      >
                        {thread.participant.fullName}
                      </p>
                      <p
                        className={`truncate text-xs mt-0.5 ${
                          hasUnread
                            ? 'font-semibold text-[var(--sw-text)]'
                            : 'text-[var(--sw-text-secondary)]'
                        }`}
                      >
                        {hasUnread
                          ? `${thread.unreadCount} new messages · ${thread.updatedAt}`
                          : `${thread.lastMessage} · ${thread.updatedAt}`}
                      </p>
                    </div>
                  </div>

                  {hasUnread && (
                    <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--sw-sky)]" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Right Chat / Empty State Pane */}
      <section
        className={`${
          activeThread ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col bg-[var(--sw-bg)]`}
      >
        {!activeThread ? (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-[var(--sw-text)] text-[var(--sw-text)]">
              <PaperPlaneTilt size={42} weight="regular" />
            </div>
            <h2 className="mt-4 text-xl font-semibold text-[var(--sw-text)]">Your messages</h2>
            <p className="mt-1 text-sm text-[var(--sw-text-secondary)]">
              Send a message to start a chat.
            </p>
            {threads[0] && (
              <button
                type="button"
                onClick={() => handleSelectThread(threads[0].id)}
                className="mt-5 rounded-lg bg-[var(--sw-sky)] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--sw-sky-hover)]"
              >
                Send message
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-[var(--sw-border)] px-4 py-3.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveId(null)}
                  className="md:hidden rounded-lg p-1 text-[var(--sw-text)] hover:bg-[var(--sw-surface-hover)]"
                  aria-label="Back to inbox"
                >
                  <ArrowLeft size={20} weight="regular" />
                </button>
                <div className="relative">
                  <img
                    src={activeThread.participant.avatarUrl}
                    alt={activeThread.participant.username}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                  {(activeThread.participant.isOnline || onlineUserIds.includes(activeThread.participant.id)) && (
                    <span className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-[var(--sw-bg)] bg-[var(--sw-online)]" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold">{activeThread.participant.fullName}</p>
                  <p className="text-xs text-[var(--sw-text-secondary)]">
                    {activeThread.participant.isOnline || onlineUserIds.includes(activeThread.participant.id)
                      ? 'Active now'
                      : 'Offline'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 text-[var(--sw-text)]">
                <button type="button" aria-label="Voice call" className="p-1.5 hover:opacity-75">
                  <Phone size={22} weight="regular" />
                </button>
                <button type="button" aria-label="Video call" className="p-1.5 hover:opacity-75">
                  <VideoCamera size={22} weight="regular" />
                </button>
                <button type="button" aria-label="Conversation info" className="p-1.5 hover:opacity-75">
                  <Info size={22} weight="regular" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {activeThread.messages.map((msg) => {
                const mine = msg.senderId === me?.id;
                return (
                  <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[70%] rounded-3xl px-4 py-2.5 text-sm ${
                        mine
                          ? 'bg-[var(--sw-accent)] text-[var(--sw-accent-ink)] font-medium'
                          : 'bg-[var(--sw-surface-hover)] text-[var(--sw-text)]'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              })}

              <FeatureFlag name="realtime_typing_indicators">
                {isTyping && (
                  <div className="text-xs italic text-[var(--sw-text-secondary)]">
                    {activeThread.participant.username} is typing...
                  </div>
                )}
              </FeatureFlag>
            </div>

            <form onSubmit={handleSend} className="p-4">
              <div className="flex items-center gap-2 rounded-full border border-[var(--sw-border)] bg-[var(--sw-bg)] px-4 py-2">
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Message..."
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--sw-text-muted)]"
                />
                {draft.trim().length > 0 && (
                  <button
                    type="submit"
                    className="text-sm font-semibold text-[var(--sw-accent)] hover:opacity-80"
                  >
                    Send
                  </button>
                )}
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
};
export default MessagesPage;
