import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { MagnifyingGlass, Play, Cards, Heart, ChatCircle, X } from '@phosphor-icons/react';
import { apiFetch } from '@/lib/apiClient';
import type { PostItem, UserSummary } from '@/types/social';

type MediaFilter = 'all' | 'post' | 'reel';

export const SearchPage: React.FC = () => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MediaFilter>('all');
  const [focused, setFocused] = useState(false);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (filter !== 'all') params.set('type', filter);

    const timer = window.setTimeout(() => {
      void apiFetch<{ users: UserSummary[]; posts: PostItem[] }>(`/api/search?${params.toString()}`)
        .then((res) => {
          if (cancelled) return;
          setUsers(res.users ?? []);
          setPosts(res.posts ?? []);
          setError(null);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, filter]);

  return (
    <div className="mx-auto max-w-5xl px-3 pt-6 pb-24 sm:px-6">
      {/* Search Bar + Filter Pills */}
      <div className="mx-auto mb-6 max-w-xl space-y-3">
        <div className="relative flex items-center">
          <MagnifyingGlass
            size={18}
            weight="regular"
            className="pointer-events-none absolute start-4 text-[var(--sw-text-muted)]"
          />
          <input
            type="search"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => window.setTimeout(() => setFocused(false), 180)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search creators, #tags, or places..."
            className="w-full rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] py-3 ps-11 pe-10 text-sm text-[var(--sw-text)] placeholder:text-[var(--sw-text-muted)] outline-none transition-colors focus:border-[var(--sw-accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute end-3 rounded-lg p-1 text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
            >
              <X size={15} weight="bold" />
            </button>
          )}

          {focused && users.length > 0 && (
            <div className="absolute inset-x-0 top-13 z-30 rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-2 shadow-2xl">
              {users.map((user) => (
                <Link
                  key={user.id}
                  to="/profile"
                  className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-[var(--sw-surface-hover)]"
                >
                  <img
                    src={user.avatarUrl}
                    alt={user.username}
                    className="h-9 w-9 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 text-sm font-semibold">
                      <span className="truncate">{user.username}</span>
                      {user.isVerified && (
                        <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[var(--sw-verified)] text-white" />
                      )}
                    </p>
                    <p className="truncate text-xs text-[var(--sw-text-secondary)]">{user.fullName}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'post', label: 'Photos' },
              { id: 'reel', label: 'Clips' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? 'bg-[var(--sw-accent)] text-[var(--sw-accent-ink)]'
                  : 'border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[var(--sw-like)]/40 bg-[var(--sw-like)]/10 p-3 text-center text-xs text-[var(--sw-like)]">
          Search error: {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="swaya-shimmer aspect-[3/4] rounded-2xl" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="py-20 text-center text-sm text-[var(--sw-text-secondary)]">
          No matching results found.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {posts.map((post) => {
            const media = post.media[0];
            const isVideo = media?.type === 'video';
            const isCarousel = post.media.length > 1;
            return (
              <Link
                key={post.id}
                to="/"
                className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)]"
              >
                <img
                  src={media?.posterUrl ?? media?.url}
                  alt={media?.alt ?? post.caption}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />

                {isVideo ? (
                  <span className="absolute end-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-xs">
                    <Play size={14} weight="fill" />
                  </span>
                ) : isCarousel ? (
                  <span className="absolute end-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-xs">
                    <Cards size={15} weight="fill" />
                  </span>
                ) : null}

                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <span className="truncate text-xs font-semibold">@{post.author.username}</span>
                  <div className="flex items-center gap-2.5 text-xs font-semibold">
                    <span className="flex items-center gap-1">
                      <Heart size={14} weight="fill" />
                      {post.likesCount}
                    </span>
                    <span className="flex items-center gap-1">
                      <ChatCircle size={14} weight="fill" />
                      {post.commentsCount}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};
export default SearchPage;
