import React, { useEffect, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import {
  BadgeCheck,
  Bookmark,
  Eye,
  Film,
  Grid3X3,
  Heart,
  MessageCircle,
  Plus,
  UserSquare2,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { getRealtimeSocket } from '@/hooks/useRealtime';
import { ProfileGridSkeleton } from '@/components/ui/Skeletons';
import { EditProfileModal } from '@/components/profile/EditProfileModal';
import { PostDetailModal } from '@/components/profile/PostDetailModal';
import { CreateStoryModal, type OwnerStory } from '@/components/profile/CreateStoryModal';
import { OwnerStoryModal } from '@/components/profile/OwnerStoryModal';
import type { PostItem, UserSummary } from '@/types/social';

export const ProfilePage: React.FC = () => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<PostItem[]>([]);
  const [taggedPosts, setTaggedPosts] = useState<PostItem[]>([]);
  const [myStories, setMyStories] = useState<OwnerStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [createStoryOpen, setCreateStoryOpen] = useState(false);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);
  const [storyViewerIndex, setStoryViewerIndex] = useState(0);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      apiFetch<{ user: UserSummary }>('/api/auth/me'),
      apiFetch<{ posts: PostItem[] }>('/api/posts?limit=30'),
      apiFetch<{ posts: PostItem[] }>('/api/posts/saved').catch(() => ({ posts: [] })),
      apiFetch<{ posts: PostItem[] }>('/api/posts/tagged').catch(() => ({ posts: [] })),
      apiFetch<{ stories: OwnerStory[] }>('/api/stories/me').catch(() => ({ stories: [] })),
    ])
      .then(([meRes, postsRes, savedRes, taggedRes, storiesRes]) => {
        if (cancelled) return;
        setUser(meRes.user);
        setPosts(postsRes.posts ?? []);
        setSavedPosts(savedRes.posts ?? []);
        setTaggedPosts(taggedRes.posts ?? []);
        setMyStories(storiesRes.stories ?? []);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const socket = getRealtimeSocket();
    const onReelView = (payload: { postId: string; viewsCount: number }) => {
      setPosts((prev) =>
        prev.map((p) => (p.id === payload.postId ? { ...p, viewsCount: payload.viewsCount } : p))
      );
      setSelectedPost((prev) =>
        prev && prev.id === payload.postId ? { ...prev, viewsCount: payload.viewsCount } : prev
      );
    };
    const onStoryView = (payload: { storyId: string; viewersCount: number }) => {
      setMyStories((prev) =>
        prev.map((s) =>
          s.id === payload.storyId ? { ...s, viewersCount: payload.viewersCount } : s
        )
      );
    };
    socket?.on('reel:view', onReelView);
    socket?.on('story:view', onStoryView);

    return () => {
      cancelled = true;
      socket?.off('reel:view', onReelView);
      socket?.off('story:view', onStoryView);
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
              <div className="relative z-10 -mt-12 shrink-0 sm:-mt-14">
                <button
                  type="button"
                  onClick={() => {
                    if (myStories.length > 0) {
                      setStoryViewerIndex(0);
                      setStoryViewerOpen(true);
                    }
                  }}
                  aria-label={myStories.length > 0 ? 'View your active stories' : user.username}
                  className={`block rounded-full transition-transform ${
                    myStories.length > 0
                      ? 'story-ring-gradient p-[3px] cursor-pointer hover:scale-[1.02] active:scale-95'
                      : 'cursor-default'
                  }`}
                >
                  <img
                    src={user.avatarUrl}
                    alt={user.username}
                    className="h-24 w-24 rounded-full border-4 border-[var(--sw-surface)] bg-[var(--sw-surface)] object-cover shadow-lg sm:h-28 sm:w-28"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setCreateStoryOpen(true)}
                  aria-label="Add story"
                  title="Add to story"
                  className="absolute bottom-0 end-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--sw-surface)] bg-[var(--sw-accent)] text-white shadow-md transition-transform hover:scale-105 active:scale-95"
                >
                  <Plus className="h-4 w-4 stroke-[2.75]" />
                </button>
              </div>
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

      {myStories.length > 0 && (
        <div className="swaya-card mt-5 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--sw-text-secondary)]">
              Your Active Stories (Live Views)
            </h2>
            <span className="text-[11px] text-[var(--sw-text-muted)]">24h window</span>
          </div>
          <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
            {myStories.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setStoryViewerIndex(idx);
                  setStoryViewerOpen(true);
                }}
                className="group relative h-24 w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--sw-border)]"
              >
                <img src={st.mediaUrl} alt={st.caption || 'Story'} className="h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/65 py-1 text-[10px] font-semibold text-white">
                  <Eye className="h-3 w-3" />
                  {st.viewersCount}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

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
          {displayPosts.map((p) => {
            const isReel = p.type === 'reel' || p.media[0]?.type === 'video';
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPost(p)}
                className="group relative aspect-square overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-start"
              >
                <img
                  src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                  alt={p.caption}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                {isReel && (
                  <span className="absolute end-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                    <Film className="h-3 w-3" />
                    {(p.viewsCount ?? 0).toLocaleString()}
                  </span>
                )}
                <div className="absolute inset-0 flex items-center justify-center gap-4 bg-black/45 text-xs font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="h-4 w-4 fill-white" />
                    {p.likesCount.toLocaleString()}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="h-4 w-4 fill-white" />
                    {p.commentsCount.toLocaleString()}
                  </span>
                  {isReel && (
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-4 w-4" />
                      {(p.viewsCount ?? 0).toLocaleString()}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </Tabs.Content>

        <Tabs.Content value="reels" className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {reelPosts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPost(p)}
              className="group relative aspect-[9/16] overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-start"
            >
              <img
                src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                alt={p.caption}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <span className="absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                <Eye className="h-3 w-3" />
                {(p.viewsCount ?? 0).toLocaleString()}
              </span>
            </button>
          ))}
        </Tabs.Content>

        <Tabs.Content value="saved" className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
          {savedPosts.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPost(p)}
              className="group relative aspect-square overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-start"
            >
              <img
                src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                alt={p.caption}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="absolute inset-0 flex items-center justify-center gap-4 bg-black/45 text-xs font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                <span className="inline-flex items-center gap-1">
                  <Heart className="h-4 w-4 fill-white" />
                  {p.likesCount.toLocaleString()}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="h-4 w-4 fill-white" />
                  {p.commentsCount.toLocaleString()}
                </span>
              </div>
            </button>
          ))}
        </Tabs.Content>

        <Tabs.Content value="tagged" className="mt-5">
          {taggedPosts.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--sw-text-secondary)]">
              No tagged posts yet. Mention @{user.username} in a post caption to see it here.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {taggedPosts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPost(p)}
                  className="group relative aspect-square overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-start"
                >
                  <img
                    src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                    alt={p.caption}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 flex items-center justify-center gap-4 bg-black/45 text-xs font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="h-4 w-4 fill-white" />
                      {p.likesCount.toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="h-4 w-4 fill-white" />
                      {p.commentsCount.toLocaleString()}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Tabs.Content>
      </Tabs.Root>

      <EditProfileModal
        open={editOpen}
        onOpenChange={setEditOpen}
        user={user}
        onSaved={(updated) => setUser(updated)}
      />

      <PostDetailModal
        post={selectedPost}
        open={selectedPost !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedPost(null);
        }}
        onPostUpdated={(updated) => {
          setSelectedPost(updated);
          setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          setSavedPosts((prev) => {
            if (updated.isSaved) {
              const exists = prev.some((p) => p.id === updated.id);
              return exists ? prev.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...prev];
            }
            return prev.filter((p) => p.id !== updated.id);
          });
        }}
        onPostDeleted={(postId) => {
          setSelectedPost(null);
          setPosts((prev) => prev.filter((p) => p.id !== postId));
          setSavedPosts((prev) => prev.filter((p) => p.id !== postId));
        }}
      />

      <CreateStoryModal
        open={createStoryOpen}
        onOpenChange={setCreateStoryOpen}
        onCreated={(story) => setMyStories((prev) => [story, ...prev])}
      />

      <OwnerStoryModal
        stories={myStories}
        initialIndex={storyViewerIndex}
        open={storyViewerOpen}
        onOpenChange={setStoryViewerOpen}
        onStoryUpdated={(updated) => {
          setMyStories((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        }}
        onStoryArchived={(story, isArchived) => {
          if (isArchived) {
            setMyStories((prev) => prev.filter((s) => s.id !== story.id));
          } else {
            setMyStories((prev) => [story, ...prev.filter((s) => s.id !== story.id)]);
          }
        }}
        onStoryDeleted={(storyId) => {
          setMyStories((prev) => prev.filter((s) => s.id !== storyId));
        }}
      />
    </div>
  );
};
export default ProfilePage;
