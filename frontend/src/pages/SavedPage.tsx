import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, Check, Film, Loader2, Music2, Plus, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { apiFetch } from '@/lib/apiClient';
import { addToast } from '@/store/uiSlice';
import { PostDetailModal } from '@/components/profile/PostDetailModal';
import type { AppDispatch } from '@/store';
import type { PostItem } from '@/types/social';

interface SavedCollection {
  id: string;
  name: string;
  postIds: string[];
}

function CollageCard({
  title,
  items,
  icon,
  onClick,
}: {
  title: string;
  items: PostItem[];
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  const thumbs = items.slice(0, 4);
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative aspect-square w-full overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-start transition-transform hover:scale-[1.01]"
    >
      {thumbs.length === 0 ? (
        <div className="flex h-full w-full items-center justify-center bg-[var(--sw-bg-elevated)] text-[var(--sw-text-muted)]">
          {icon ?? <Film className="h-8 w-8 opacity-40" />}
        </div>
      ) : (
        <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5 bg-[var(--sw-bg)]">
          {[0, 1, 2, 3].map((idx) => {
            const item = thumbs[idx];
            return item ? (
              <img
                key={item.id}
                src={item.media[0]?.posterUrl ?? item.media[0]?.url}
                alt={item.caption}
                className="h-full w-full object-cover"
              />
            ) : (
              <div key={idx} className="h-full w-full bg-[var(--sw-bg-elevated)]" />
            );
          })}
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4">
        <p className="text-base font-bold text-white">{title}</p>
        <p className="text-[11px] text-white/75">{items.length} saved</p>
      </div>
    </button>
  );
}

export const SavedPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [collections, setCollections] = useState<SavedCollection[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCollection, setActiveCollection] = useState<'all' | 'audio' | string | null>(null);
  const [selectedPost, setSelectedPost] = useState<PostItem | null>(null);

  const [newColOpen, setNewColOpen] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void apiFetch<{ posts: PostItem[]; collections?: SavedCollection[] }>('/api/posts/saved')
      .then((res) => {
        if (cancelled) return;
        setPosts(res.posts ?? []);
        setCollections(res.collections ?? []);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          dispatch(addToast({ message: err.message || 'Could not load saved posts', variant: 'error' }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const audioPosts = posts.filter((p) => Boolean(p.audioTrack) || p.media[0]?.type === 'video');

  const activeItems: PostItem[] = (() => {
    if (activeCollection === 'all') return posts;
    if (activeCollection === 'audio') return audioPosts;
    const found = collections.find((c) => c.id === activeCollection);
    if (!found) return [];
    return posts.filter((p) => found.postIds.includes(p.id));
  })();

  const activeTitle = (() => {
    if (activeCollection === 'all') return 'All posts';
    if (activeCollection === 'audio') return 'Audio & Reels';
    return collections.find((c) => c.id === activeCollection)?.name ?? 'Saved';
  })();

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    setCreating(true);
    try {
      const res = await apiFetch<{ collections: SavedCollection[] }>('/api/posts/saved/collections', {
        method: 'POST',
        body: JSON.stringify({
          name: newColName.trim(),
          postIds: Array.from(pickedIds),
        }),
      });
      setCollections(res.collections ?? []);
      setNewColName('');
      setPickedIds(new Set());
      setNewColOpen(false);
      dispatch(addToast({ message: 'Collection created', variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not create collection',
          variant: 'error',
        })
      );
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--sw-text-muted)]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-24">
      {/* Top Bar matching Swaya Saved */}
      <div className="mb-6 flex items-center justify-between gap-4">
        {activeCollection ? (
          <button
            type="button"
            onClick={() => setActiveCollection(null)}
            className="inline-flex items-center gap-2 text-sm font-bold hover:opacity-80"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{activeTitle}</span>
          </button>
        ) : (
          <p className="text-xs text-[var(--sw-text-muted)]">Only you can see what you&apos;ve saved</p>
        )}

        <button
          type="button"
          onClick={() => setNewColOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sw-accent)] hover:opacity-80"
        >
          <Plus className="h-4 w-4" />
          <span>New Collection</span>
        </button>
      </div>

      {!activeCollection ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CollageCard
            title="All posts"
            items={posts}
            onClick={() => setActiveCollection('all')}
          />
          <CollageCard
            title="Audio"
            items={audioPosts}
            icon={<Music2 className="h-8 w-8 opacity-40" />}
            onClick={() => setActiveCollection('audio')}
          />
          {collections.map((col) => (
            <CollageCard
              key={col.id}
              title={col.name}
              items={posts.filter((p) => col.postIds.includes(p.id))}
              onClick={() => setActiveCollection(col.id)}
            />
          ))}
        </div>
      ) : activeItems.length === 0 ? (
        <div className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] py-16 text-center text-sm text-[var(--sw-text-muted)]">
          No saved items in {activeTitle} yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {activeItems.map((p) => (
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
              {p.audioTrack && (
                <span className="absolute bottom-2 start-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-medium text-white">
                  <Music2 className="h-3 w-3" />
                  <span className="max-w-[100px] truncate">{p.audioTrack}</span>
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      <PostDetailModal
        post={selectedPost}
        open={selectedPost !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setSelectedPost(null);
        }}
        onPostUpdated={(updated) => {
          setSelectedPost(updated);
          if (!updated.isSaved) {
            setPosts((prev) => prev.filter((p) => p.id !== updated.id));
          } else {
            setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
          }
        }}
        onPostDeleted={(postId) => {
          setSelectedPost(null);
          setPosts((prev) => prev.filter((p) => p.id !== postId));
        }}
      />

      <Dialog.Root open={newColOpen} onOpenChange={setNewColOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-5 text-[var(--sw-text)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--sw-border)] pb-3">
              <Dialog.Title className="text-sm font-bold">New Collection</Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="rounded-full p-1 hover:bg-[var(--sw-surface-hover)]">
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <form onSubmit={handleCreateCollection} className="mt-4 space-y-4">
              <input
                type="text"
                maxLength={60}
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="Collection name"
                className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sw-accent)]"
              />
              {posts.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-[var(--sw-text-muted)]">
                    Add from saved posts (optional)
                  </p>
                  <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto">
                    {posts.map((p) => {
                      const picked = pickedIds.has(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setPickedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(p.id)) next.delete(p.id);
                              else next.add(p.id);
                              return next;
                            })
                          }
                          className="relative aspect-square overflow-hidden rounded-xl border border-[var(--sw-border)]"
                        >
                          <img
                            src={p.media[0]?.posterUrl ?? p.media[0]?.url}
                            alt={p.caption}
                            className="h-full w-full object-cover"
                          />
                          <span
                            className={`absolute end-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border ${
                              picked ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)] text-white' : 'border-white bg-black/40'
                            }`}
                          >
                            {picked && <Check className="h-3 w-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <button
                type="submit"
                disabled={creating || !newColName.trim()}
                className="w-full rounded-xl bg-[var(--sw-accent)] py-2.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Collection'}
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
};
export default SavedPage;
