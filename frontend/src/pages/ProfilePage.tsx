import React, { useEffect, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { BadgeCheck, Bookmark, Film, Grid3X3, UserSquare2 } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { ProfileGridSkeleton } from '@/components/ui/Skeletons';
import { EditProfileModal } from '@/components/profile/EditProfileModal';
import type { PostItem, UserSummary } from '@/types/social';

export const ProfilePage: React.FC = () => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      apiFetch<{ user: UserSummary }>('/api/auth/me'),
      apiFetch<{ posts: PostItem[] }>('/api/posts?limit=30'),
    ])
      .then(([meRes, postsRes]) => {
        if (cancelled) return;
        setUser(meRes.user);
        setPosts(postsRes.posts ?? []);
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

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-6 space-y-6">
        <div className="swaya-shimmer h-48 w-full rounded-2xl" />
        <ProfileGridSkeleton />
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-[var(--sw-like)]">
        Failed to load profile: {error ?? 'User not found'}
      </div>
    );
  }

  const userPosts = posts.filter((p) => p.author.id === user.id || p.author.username === user.username);
  const displayPosts = userPosts.length > 0 ? userPosts : posts;
  const savedPosts = posts.filter((p) => p.isSaved);
  const reelPosts = posts.filter((p) => p.media[0]?.type === 'video');

  return (
    <div className="mx-auto max-w-4xl px-3 py-6 sm:px-5">
      <div className="swaya-card overflow-hidden">
        {user.coverUrl ? (
          <img src={user.coverUrl} alt="Cover" className="h-28 w-full object-cover sm:h-36" />
        ) : (
          <div className="h-24 w-full story-ring-gradient opacity-80" />
        )}
        <div className="px-6 pb-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-end">
              <img
                src={user.avatarUrl}
                alt={user.username}
                className="relative z-10 -mt-12 h-24 w-24 shrink-0 rounded-2xl border-4 border-[var(--sw-surface)] bg-[var(--sw-surface)] object-cover shadow-lg sm:h-28 sm:w-28"
              />
              <div className="text-center sm:text-start">
                <h1 className="flex items-center justify-center sm:justify-start gap-1.5 text-xl font-bold font-display">
                  {user.fullName}
                  {user.isVerified && (
                    <BadgeCheck className="h-5 w-5 fill-[var(--sw-verified)] text-white" />
                  )}
                </h1>
                <p className="text-xs text-[var(--sw-text-muted)]">@{user.username}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="mx-auto sm:mx-0 rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] px-4 py-2 text-xs font-semibold transition-all hover:bg-[var(--sw-surface-hover)] active:scale-95"
            >
              Edit profile
            </button>
          </div>

          <p className="mt-4 text-sm whitespace-pre-line text-center sm:text-start text-[var(--sw-text-secondary)]">
            {user.bio}
          </p>

          <div className="mt-5 flex justify-center gap-3 sm:justify-start">
            <div className="rounded-xl bg-[var(--sw-bg-elevated)] px-4 py-2 text-center">
              <p className="text-sm font-bold font-display">{user.postsCount ?? displayPosts.length}</p>
              <p className="text-[11px] text-[var(--sw-text-muted)]">Drops</p>
            </div>
            <div className="rounded-xl bg-[var(--sw-bg-elevated)] px-4 py-2 text-center">
              <p className="text-sm font-bold font-display">
                {(user.followersCount ?? 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-[var(--sw-text-muted)]">Followers</p>
            </div>
            <div className="rounded-xl bg-[var(--sw-bg-elevated)] px-4 py-2 text-center">
              <p className="text-sm font-bold font-display">{user.followingCount ?? 0}</p>
              <p className="text-[11px] text-[var(--sw-text-muted)]">Following</p>
            </div>
          </div>
        </div>
      </div>

      <Tabs.Root defaultValue="posts" className="mt-6">
        <Tabs.List className="mx-auto flex w-fit gap-1 rounded-full border border-[var(--sw-border)] bg-[var(--sw-surface)] p-1">
          {[
            { value: 'posts', label: 'Drops', icon: Grid3X3 },
            { value: 'reels', label: 'Clips', icon: Film },
            { value: 'saved', label: 'Saved', icon: Bookmark },
            { value: 'tagged', label: 'Tagged', icon: UserSquare2 },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <Tabs.Trigger
                key={tab.value}
                value={tab.value}
                className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-[var(--sw-text-secondary)] transition-colors data-[state=active]:bg-[var(--sw-accent)] data-[state=active]:text-[var(--sw-accent-ink)]"
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>

        <Tabs.Content value="posts" className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {displayPosts.map((p) => (
            <div
              key={p.id}
              className="group relative aspect-square overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)]"
            >
              <img
                src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                alt={p.caption}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </div>
          ))}
        </Tabs.Content>

        <Tabs.Content value="reels" className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {reelPosts.map((p) => (
            <div
              key={p.id}
              className="aspect-[9/16] overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)]"
            >
              <img
                src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                alt={p.caption}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </Tabs.Content>

        <Tabs.Content value="saved" className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {savedPosts.map((p) => (
            <div
              key={p.id}
              className="aspect-square overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)]"
            >
              <img
                src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                alt={p.caption}
                className="h-full w-full object-cover"
              />
            </div>
          ))}
        </Tabs.Content>

        <Tabs.Content value="tagged" className="py-12 text-center text-sm text-[var(--sw-text-secondary)]">
          No tagged posts yet.
        </Tabs.Content>
      </Tabs.Root>

      <EditProfileModal
        open={editOpen}
        onOpenChange={setEditOpen}
        user={user}
        onSaved={(updated) => setUser(updated)}
      />
    </div>
  );
};
export default ProfilePage;
