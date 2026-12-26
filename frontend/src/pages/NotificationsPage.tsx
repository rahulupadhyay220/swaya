import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { DotsThree, Check } from '@phosphor-icons/react';
import { CURRENT_USER } from '@/mocks/data';
import { setUnreadNotifications, addToast } from '@/store/uiSlice';
import { apiFetch } from '@/lib/apiClient';
import type { AppDispatch } from '@/store';
import type { NotificationItem, UserSummary } from '@/types/social';

type FilterTab = 'all' | 'like' | 'comment' | 'follow';

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'like', label: 'Likes' },
  { id: 'comment', label: 'My posts' },
  { id: 'follow', label: 'Mentions & Circle' },
];

export const NotificationsPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const [me, setMe] = useState<UserSummary>(CURRENT_USER);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      apiFetch<{ user: UserSummary }>('/api/auth/me'),
      apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),
    ])
      .then(([meRes, notifRes]) => {
        if (cancelled) return;
        if (meRes.user) setMe(meRes.user);
        setItems(notifRes.notifications ?? []);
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

  const filtered = useMemo(() => {
    if (activeTab === 'all') return items;
    return items.filter((n) => n.type === activeTab);
  }, [items, activeTab]);

  const markAllRead = () => {
    setItems((prev) => prev.map((n) => ({ ...n, read: true })));
    dispatch(setUnreadNotifications(0));
    void apiFetch('/api/notifications/read', { method: 'POST', body: JSON.stringify({}) }).catch(() => undefined);
    dispatch(addToast({ message: 'All notifications marked as read', variant: 'success' }));
  };

  const markSingleRead = (id: string) => {
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    void apiFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ ids: [id] }),
    }).catch(() => undefined);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl justify-center gap-6 px-3 py-6 sm:px-5">
      <aside className="hidden lg:flex w-[250px] shrink-0 flex-col gap-3">
        <div className="swaya-card overflow-hidden">
          <div className="relative z-0 h-16 w-full story-ring-gradient opacity-85" />
          <div className="relative z-10 px-4 pb-4">
            <img
              src={me.avatarUrl}
              alt={me.fullName}
              className="relative z-10 -mt-8 h-16 w-16 rounded-full border-4 border-[var(--sw-surface)] bg-[var(--sw-surface)] object-cover shadow-md"
            />
            <div className="mt-2 flex items-center gap-1.5">
              <h2 className="text-base font-bold font-display truncate">{me.fullName}</h2>
              {me.isVerified && (
                <BadgeCheck className="h-4 w-4 shrink-0 fill-[var(--sw-verified)] text-white" />
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-secondary)]">
              {me.bio}
            </p>
          </div>
        </div>
      </aside>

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
            onClick={markAllRead}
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
              No notifications in this category yet.
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => markSingleRead(item.id)}
                className={`flex cursor-pointer items-start justify-between gap-3 border-b border-[var(--sw-border-subtle)] px-4 py-3.5 last:border-b-0 transition-colors hover:bg-[var(--sw-surface-hover)]/60 ${
                  !item.read ? 'bg-[var(--sw-accent)]/10' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex items-center gap-2 pt-1 shrink-0">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        !item.read ? 'bg-[var(--sw-fuchsia)]' : 'bg-transparent'
                      }`}
                    />
                    <img
                      src={item.actor.avatarUrl}
                      alt={item.actor.username}
                      className="h-11 w-11 rounded-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 text-sm leading-snug">
                    <p>
                      <span className="font-semibold">{item.actor.fullName}</span>{' '}
                      <span className="text-[var(--sw-text-secondary)]">{item.message}</span>
                    </p>

                    {item.type === 'follow' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void apiFetch(`/api/users/${item.actor.id}/follow`, { method: 'POST' })
                            .then(() => dispatch(addToast({ message: `Followed @${item.actor.username}`, variant: 'success' })))
                            .catch(() => undefined);
                        }}
                        className="mt-2 rounded-full border border-[var(--sw-accent)] px-3.5 py-1 text-xs font-semibold text-[var(--sw-fuchsia)] hover:bg-[var(--sw-accent)] hover:text-white transition-colors"
                      >
                        Follow back
                      </button>
                    )}

                    {item.postId && (
                      <Link
                        to="/"
                        onClick={(e) => e.stopPropagation()}
                        className="mt-2 inline-block rounded-full border border-[var(--sw-border)] px-3.5 py-1 text-xs font-semibold text-[var(--sw-text)] hover:border-[var(--sw-accent)] transition-colors"
                      >
                        View post
                      </Link>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-[var(--sw-text-muted)]">
                  <span>{item.createdAt}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      markSingleRead(item.id);
                    }}
                    aria-label="Notification options"
                    className="rounded-full p-1 hover:bg-[var(--sw-surface-hover)] hover:text-[var(--sw-text)]"
                  >
                    <DotsThree size={18} weight="bold" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      <aside className="hidden xl:block w-[240px] shrink-0 pt-2 text-center text-xs leading-relaxed text-[var(--sw-text-muted)]">
        <p>About · Accessibility · Help Center</p>
        <p className="mt-1">Privacy & Terms · Telemetry</p>
        <p className="mt-3 font-semibold text-[var(--sw-text-secondary)]">
          SWAYA © {new Date().getFullYear()}
        </p>
      </aside>
    </div>
  );
};
export default NotificationsPage;
