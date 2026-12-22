import React, { useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { MagnifyingGlass, X, ClockCounterClockwise, Hash } from '@phosphor-icons/react';
import { MOCK_POSTS, MOCK_USERS } from '@/mocks/data';

const RECENT_KEY = 'swaya-recent-searches';

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export const SearchDrawer: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>(loadRecent);

  const saveRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((r) => r !== clean)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const removeRecent = (term: string) => {
    const next = recent.filter((r) => r !== term);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const clearRecent = () => {
    setRecent([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      // ignore
    }
  };

  const matchedUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return MOCK_USERS.filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.fullName.toLowerCase().includes(q) ||
        (u.bio?.toLowerCase().includes(q) ?? false)
    );
  }, [query]);

  const matchedPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return MOCK_POSTS.filter(
      (p) =>
        p.caption.toLowerCase().includes(q) ||
        (p.location?.toLowerCase().includes(q) ?? false) ||
        p.author.username.toLowerCase().includes(q)
    );
  }, [query]);

  const trendingTags = ['#minimalism', '#tokyo', '#dolomites', '#swayalive', '#photography'];

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 start-0 z-50 flex w-full max-w-md flex-col border-e border-[var(--sw-border)] bg-[var(--sw-bg)] p-5 shadow-2xl focus:outline-none"
        >
          <div className="flex items-center justify-between pb-4">
            <Dialog.Title className="text-lg font-bold font-display">Search</Dialog.Title>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              className="rounded-lg p-1.5 text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)] hover:text-[var(--sw-text)]"
            >
              <X size={20} weight="regular" />
            </button>
          </div>

          <div className="relative">
            <MagnifyingGlass
              size={18}
              weight="regular"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-[var(--sw-text-muted)]"
            />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators, #tags, or places..."
              className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] py-2.5 ps-10 pe-4 text-sm text-[var(--sw-text)] placeholder:text-[var(--sw-text-muted)] outline-none focus:border-[var(--sw-accent)]"
            />
          </div>

          <div className="mt-5 flex-1 space-y-5 overflow-y-auto">
            {!query.trim() ? (
              <>
                <div>
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                      Recent
                    </span>
                    {recent.length > 0 && (
                      <button
                        type="button"
                        onClick={clearRecent}
                        className="text-xs font-semibold text-[var(--sw-accent)] hover:underline"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {recent.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[var(--sw-text-secondary)]">
                      No recent searches.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {recent.map((term) => (
                        <div
                          key={term}
                          className="flex items-center justify-between rounded-xl px-2.5 py-2 hover:bg-[var(--sw-surface-hover)]"
                        >
                          <button
                            type="button"
                            onClick={() => setQuery(term)}
                            className="flex flex-1 items-center gap-3 text-start text-sm"
                          >
                            <ClockCounterClockwise size={17} className="text-[var(--sw-text-muted)]" />
                            <span className="truncate">{term}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => removeRecent(term)}
                            aria-label={`Remove ${term}`}
                            className="p-1 text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                    Trending Tags
                  </span>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {trendingTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setQuery(tag)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3 py-1 text-xs font-medium text-[var(--sw-text-secondary)] hover:border-[var(--sw-accent)] hover:text-[var(--sw-text)]"
                      >
                        <Hash size={12} />
                        {tag.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                {matchedUsers.length > 0 && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                      Creators
                    </span>
                    <div className="mt-2 space-y-1">
                      {matchedUsers.map((user) => (
                        <button
                          key={user.id}
                          type="button"
                          onClick={() => {
                            saveRecent(user.username);
                            onClose();
                            navigate('/profile');
                          }}
                          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start hover:bg-[var(--sw-surface-hover)]"
                        >
                          <img
                            src={user.avatarUrl}
                            alt={user.username}
                            className="h-10 w-10 rounded-full object-cover"
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1 text-sm font-semibold">
                              <span className="truncate">{user.username}</span>
                              {user.isVerified && (
                                <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[var(--sw-verified)] text-white" />
                              )}
                            </p>
                            <p className="truncate text-xs text-[var(--sw-text-secondary)]">
                              {user.fullName}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {matchedPosts.length > 0 && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--sw-text-muted)]">
                      Posts & Places
                    </span>
                    <div className="mt-2 space-y-1.5">
                      {matchedPosts.map((post) => (
                        <button
                          key={post.id}
                          type="button"
                          onClick={() => {
                            saveRecent(query);
                            onClose();
                            navigate('/');
                          }}
                          className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-start hover:bg-[var(--sw-surface-hover)]"
                        >
                          <img
                            src={post.media[0]?.posterUrl ?? post.media[0]?.url}
                            alt={post.caption}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">@{post.author.username}</p>
                            <p className="truncate text-xs text-[var(--sw-text-secondary)]">
                              {post.caption}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {matchedUsers.length === 0 && matchedPosts.length === 0 && (
                  <p className="py-10 text-center text-sm text-[var(--sw-text-secondary)]">
                    No results found for "{query}".
                  </p>
                )}
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
