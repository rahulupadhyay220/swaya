import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { Check } from '@phosphor-icons/react';
import { setUnreadNotifications, addToast } from '@/store/uiSlice';
import { apiFetch } from '@/lib/apiClient';
import { getRealtimeSocket } from '@/hooks/useRealtime';
import type { AppDispatch, RootState } from '@/store';
import type { NotificationItem } from '@/types/social';

type FilterTab = 'all' | 'like' | 'comment' | 'follow';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'like', label: 'Likes' },
  { id: 'comment', label: 'Comments' },
  { id: 'follow', label: 'Follows' },
];

const BUCKET_LABELS: Record<'today' | 'this_week' | 'earlier', string> = {
  today: 'Today',
  this_week: 'This week',
  earlier: 'Earlier',
};

export const NotificationsPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const notifRes = await apiFetch<{
        notifications: NotificationItem[];
        unreadCount?: number;
      }>('/api/notifications');
      setItems(notifRes.notifications ?? []);
      if (typeof notifRes.unreadCount === 'number') {
        dispatch(setUnreadNotifications(notifRes.unreadCount));
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    void loadNotifications();
    const socket = getRealtimeSocket();
    const onNew = () => {
      void loadNotifications();
    };
    socket?.on('notification:new', onNew);
    return () => {
      socket?.off('notification:new', onNew);
    };
  }, [loadNotifications]);

  const filtered = useMemo(() => {
    if (activeTab === 'all') return items;
    return items.filter((n) => n.type === activeTab);
  }, [items, activeTab]);

  const grouped = useMemo(() => {
    const groups: Record<'today' | 'this_week' | 'earlier', NotificationItem[]> = {
      today: [],
      this_week: [],
      earlier: [],
    };
    for (const item of filtered) {
      const b = item.bucket ?? 'today';
      groups[b].push(item);
    }
    return groups;
  }, [filtered]);

  const markAllRead = async () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    dispatch(setUnreadNotifications(0));
    await apiFetch('/api/notifications/read', { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined);
    dispatch(addToast({ message: 'All notifications marked as read', variant: 'success' }));
  };

  const markSingleRead = (id: string) => {
    const target = items.find((n) => n.id === id);
    if (!target || target.read) return;
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    const nextUnread = items.filter((n) => n.id !== id && !n.read).length;
    dispatch(setUnreadNotifications(nextUnread));
    void apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: [id] }),
    }).catch(() => undefined);
  };

  const handleToggleFollow = async (actorId: string, username: string) => {
    try {
      const res = await apiFetch<{ isFollowing: boolean }>(`/api/users/${actorId}/follow`, {
        method: 'POST',
      });
      setItems((prev) =>
        prev.map((n) =>
          n.actor.id === actorId ? { ...n, actor: { ...n.actor, isFollowing: res.isFollowing } } : n
        )
      );
      dispatch(
        addToast({
          message: res.isFollowing ? `Following @${username}` : `Unfollowed @${username}`,
          variant: 'success',
        })
      );
    } catch {
      dispatch(addToast({ message: 'Could not update follow status', variant: 'error' }));
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl justify-center gap-6 px-3 py-6 sm:px-5">
      {currentUser && (
        <aside className="hidden lg:flex w-[250px] shrink-0 flex-col gap-3">
          <div className="swaya-card overflow-hidden">
            <div className="relative z-0 h-16 w-full story-ring-gradient opacity-85" />
            <div className="relative z-10 px-4 pb-4">
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.fullName}
                className="relative z-10 -mt-8 h-16 w-16 rounded-full border-4 border-[var(--sw-surface)] bg-[var(--sw-surface)] object-cover shadow-md"
              />
              <div className="mt-2 flex items-center gap-1.5">
                <h2 className="text-base font-bold font-display truncate">{currentUser.fullName}</h2>
                {currentUser.isVerified && (
                  <BadgeCheck className="h-4 w-4 shrink-0 fill-[var(--sw-verified)] text-white" />
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-secondary)]">
                {currentUser.bio}
              </p>
            </div>
          </div>
        </aside>
      )}

      <section className="w-full max-w-[600px] space-y-3">
        <div className="swaya-card flex items-center justify-between gap-2 px-4 py-3">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
            {FILTER_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--sw-accent)] text-[var(--sw-accent-ink)]'
                      : 'border border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => void markAllRead()}
            title="Mark all as read"
            className="shrink-0 rounded-full border border-[var(--sw-border)] p-1.5 text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]"
          >
            <Check size={14} weight="bold" />
          </button>
        </div>

        <div className="swaya-card overflow-hidden">
          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="swaya-shimmer h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : error ? (
            <div className="px-6 py-10 text-center text-sm text-[var(--sw-like)]">
              Failed to load notifications: {error}
            </div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[var(--sw-text-secondary)]">
              No notifications yet.
            </div>
          ) : (
            (['today', 'this_week', 'earlier'] as const).map((bucketKey) => {
              const list = grouped[bucketKey];
              if (list.length === 0) return null;
              return (
                <div key={bucketKey}>
                  <div className="border-b border-[var(--sw-border-subtle)] bg-[var(--sw-bg-elevated)]/40 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--sw-text-muted)]">
                    {BUCKET_LABELS[bucketKey]}
                  </div>
                  {list.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => markSingleRead(item.id)}
                      className={`flex cursor-pointer items-center justify-between gap-3 border-b border-[var(--sw-border-subtle)] px-4 py-3 last:border-b-0 transition-colors hover:bg-[var(--sw-surface-hover)]/60 ${
                        !item.read ? 'bg-[var(--sw-accent)]/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            !item.read ? 'bg-[var(--sw-fuchsia)]' : 'bg-transparent'
                          }`}
                        />
                        <img
                          src={item.actor.avatarUrl}
                          alt={item.actor.username}
                          className="h-11 w-11 shrink-0 rounded-full object-cover"
                        />
                        <div className="min-w-0 text-sm leading-snug">
                          <p>
                            <span className="font-semibold">{item.actor.username}</span>{' '}
                            <span className="text-[var(--sw-text-secondary)]">{item.message}</span>{' '}
                            <span className="text-xs text-[var(--sw-text-muted)]">{item.createdAt}</span>
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {item.type === 'follow' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleFollow(item.actor.id, item.actor.username);
                            }}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                              item.actor.isFollowing
                                ? 'border border-[var(--sw-border)] text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
                                : 'bg-[var(--sw-accent)] text-white hover:opacity-90'
                            }`}
                          >
                            {item.actor.isFollowing ? 'Following' : 'Follow back'}
                          </button>
                        ) : item.postThumbnail ? (
                          <Link
                            to="/"
                            onClick={(e) => e.stopPropagation()}
                            className="block h-11 w-11 overflow-hidden rounded-lg border border-[var(--sw-border)]"
                          >
                            <img
                              src={item.postThumbnail}
                              alt="Post"
                              className="h-full w-full object-cover"
                            />
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
export default NotificationsPage;
