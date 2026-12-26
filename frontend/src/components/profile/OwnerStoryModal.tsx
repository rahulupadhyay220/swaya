import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  Loader2,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { useDispatch } from 'react-redux';
import { apolloClient } from '@/graphql/apolloClient';
import { apiFetch } from '@/lib/apiClient';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import type { OwnerStory } from './CreateStoryModal';

interface OwnerStoryModalProps {
  stories: OwnerStory[];
  initialIndex?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStoryUpdated: (updated: OwnerStory) => void;
  onStoryArchived: (story: OwnerStory, isArchived: boolean) => void;
  onStoryDeleted: (storyId: string) => void;
}

export const OwnerStoryModal: React.FC<OwnerStoryModalProps> = ({
  stories,
  initialIndex = 0,
  open,
  onOpenChange,
  onStoryUpdated,
  onStoryArchived,
  onStoryDeleted,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const [index, setIndex] = useState(initialIndex);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showArchiveHint, setShowArchiveHint] = useState(true);
  const [editing, setEditing] = useState(false);
  const [captionDraft, setCaptionDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setIndex(Math.min(initialIndex, Math.max(0, stories.length - 1)));
    setMenuOpen(false);
    setEditing(false);
    setConfirmDelete(false);
    setShowViewers(false);
  }, [initialIndex, open, stories.length]);

  const current = stories[index];
  if (!current) return null;

  const patchStory = async (payload: Partial<Pick<OwnerStory, 'caption' | 'allowComments' | 'isAiGenerated'>>, toastMsg: string) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ story: OwnerStory }>(`/api/stories/${current.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onStoryUpdated(res.story);
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: toastMsg, variant: 'success' }));
      return true;
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to update story',
          variant: 'error',
        })
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await patchStory({ caption: captionDraft.trim() }, 'Story updated');
    if (ok) setEditing(false);
  };

  const handleToggleArchive = async () => {
    const nextArchived = !current.isArchived;
    setMenuOpen(false);
    setBusy(true);
    try {
      const res = await apiFetch<{ story: OwnerStory }>(`/api/stories/${current.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ isArchived: nextArchived }),
      });
      onStoryArchived(res.story, nextArchived);
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(
        addToast({
          message: nextArchived ? 'Story archived' : 'Story restored from archive',
          variant: 'success',
        })
      );
      if (stories.length <= 1) onOpenChange(false);
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not update archive status',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/stories/${current.id}`, { method: 'DELETE' });
      onStoryDeleted(current.id);
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: 'Story deleted', variant: 'info' }));
      setConfirmDelete(false);
      if (stories.length <= 1) onOpenChange(false);
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not delete story',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMedia = async () => {
    setMenuOpen(false);
    try {
      const res = await fetch(current.mediaUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swaya-story-${current.id}.${current.mediaType === 'video' ? 'mp4' : 'jpg'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      dispatch(
        addToast({
          message: current.mediaType === 'video' ? 'Video saved' : 'Photo saved',
          variant: 'success',
        })
      );
    } catch {
      window.open(current.mediaUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleShare = async () => {
    setMenuOpen(false);
    const shareUrl = `${window.location.origin}/?story=${current.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'SWAYA Story', url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      dispatch(addToast({ message: 'Story link copied', variant: 'success' }));
    } catch {
      dispatch(addToast({ message: 'Could not copy story link', variant: 'error' }));
    }
  };

  const handleSend = () => {
    setMenuOpen(false);
    onOpenChange(false);
    navigate('/messages');
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-black text-white shadow-2xl">
          {/* Progress Bars */}
          <div className="absolute inset-x-3 top-2.5 z-20 flex gap-1">
            {stories.map((s, i) => (
              <div key={s.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
                <div className={`h-full bg-white ${i <= index ? 'w-full' : 'w-0'}`} />
              </div>
            ))}
          </div>

          {/* Top Controls */}
          <div className="absolute inset-x-3 top-5 z-20 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold drop-shadow">
              <span>{current.isArchived ? 'Archived' : 'Active'} • {current.createdAt}</span>
              {current.isAiGenerated && (
                <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-medium backdrop-blur-sm">
                  AI info
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Story options"
                onClick={() => {
                  setMenuOpen((v) => !v);
                  setShowViewers(false);
                }}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 hover:bg-black/75"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>

              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/50 hover:bg-black/75"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* Media */}
          <div className="relative aspect-[9/16] w-full bg-black">
            {current.mediaType === 'video' ? (
              <video src={current.mediaUrl} controls autoPlay className="h-full w-full object-cover" />
            ) : (
              <img src={current.mediaUrl} alt={current.caption || 'Story'} className="h-full w-full object-cover" />
            )}

            {stories.length > 1 && index > 0 && (
              <button
                type="button"
                aria-label="Previous story"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="absolute start-2 top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-1.5 hover:bg-black/70"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            {stories.length > 1 && index < stories.length - 1 && (
              <button
                type="button"
                aria-label="Next story"
                onClick={() => setIndex((i) => Math.min(stories.length - 1, i + 1))}
                className="absolute end-2 top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-1.5 hover:bg-black/70"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}

            {current.caption && !editing && (
              <div className="absolute inset-x-4 bottom-16 rounded-xl bg-black/60 px-3.5 py-2 text-center text-xs font-medium backdrop-blur-sm">
                {current.caption}
              </div>
            )}

            {/* Bottom Views Bar */}
            <button
              type="button"
              onClick={() => {
                setShowViewers((v) => !v);
                setMenuOpen(false);
              }}
              className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 to-transparent px-4 py-3 text-xs font-semibold"
            >
              <span className="inline-flex items-center gap-1.5">
                <Eye className="h-4 w-4 text-[var(--sw-sky)]" />
                <span>Seen by {current.viewersCount}</span>
              </span>
              <span className="text-[11px] text-white/70">
                {showViewers ? 'Hide viewers' : 'Viewers'}
              </span>
            </button>

            {/* Swaya Bottom Story Action Sheet */}
            {menuOpen && (
              <div
                onClick={() => setMenuOpen(false)}
                className="absolute inset-0 z-30 flex items-end bg-black/50"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full rounded-t-2xl bg-zinc-900 px-5 pb-5 pt-3 text-white shadow-2xl"
                >
                  <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-zinc-600" />

                  {!current.isArchived && showArchiveHint && (
                    <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-zinc-800/80 px-3.5 py-2.5 text-xs text-zinc-200">
                      <div className="flex items-center gap-2.5">
                        <History className="h-4 w-4 shrink-0 text-zinc-300" />
                        <span>Archive stories while they&apos;re active.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowArchiveHint(false)}
                        className="text-zinc-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  <div className="flex flex-col text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(true);
                      }}
                      className="py-2.5 text-start font-medium text-rose-500 hover:opacity-80"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setCaptionDraft(current.caption ?? '');
                        setEditing(true);
                        setConfirmDelete(false);
                      }}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      Edit story
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive()}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      {current.isArchived ? 'Restore from archive' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveMedia()}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      {current.mediaType === 'video' ? 'Save video' : 'Save photo'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSend}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        void patchStory(
                          { isAiGenerated: !current.isAiGenerated },
                          !current.isAiGenerated ? 'AI label added' : 'AI label removed'
                        );
                      }}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      {current.isAiGenerated ? 'Remove AI label' : 'Edit AI label'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShare()}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenChange(false);
                        navigate('/settings/stories');
                      }}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      Go to story settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        const nextAllow = current.allowComments === false;
                        void patchStory(
                          { allowComments: nextAllow },
                          nextAllow ? 'Commenting turned on' : 'Commenting turned off'
                        );
                      }}
                      className="py-2.5 text-start hover:opacity-80"
                    >
                      {current.allowComments === false ? 'Turn on commenting' : 'Turn off commenting'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Inline Edit Panel */}
          {editing && (
            <form onSubmit={handleSaveEdit} className="space-y-2.5 border-t border-white/15 bg-zinc-950 p-4">
              <input
                type="text"
                maxLength={300}
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Update story caption..."
                className="w-full rounded-xl border border-white/20 bg-black px-3 py-2 text-xs text-white outline-none focus:border-[var(--sw-accent)]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-lg border border-white/20 px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sw-accent)] px-3 py-1.5 text-xs font-semibold"
                >
                  {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Save
                </button>
              </div>
            </form>
          )}

          {/* Delete Confirmation */}
          {confirmDelete && (
            <div className="border-t border-red-500/30 bg-zinc-950 p-4 text-xs">
              <p className="font-semibold text-red-400">Delete this story permanently?</p>
              <div className="mt-2.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border border-white/20 px-3 py-1.5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white"
                >
                  {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* Viewers Drawer */}
          {showViewers && (
            <div className="max-h-44 overflow-y-auto border-t border-white/15 bg-zinc-950 p-4 space-y-2">
              {current.viewers.length === 0 ? (
                <p className="text-center text-xs text-white/60">No viewers yet.</p>
              ) : (
                current.viewers.map((v) => (
                  <div key={v.id} className="flex items-center gap-2.5">
                    <img src={v.avatarUrl} alt={v.username} className="h-7 w-7 rounded-full object-cover" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{v.username}</p>
                      <p className="truncate text-[10px] text-white/60">{v.fullName}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
