import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Bookmark,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Send,
  X,
} from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import { apolloClient } from '@/graphql/apolloClient';
import { apiFetch } from '@/lib/apiClient';
import { getRealtimeSocket } from '@/hooks/useRealtime';
import { addToast } from '@/store/uiSlice';
import { ImageGallery } from '@/components/feed/ImageGallery';
import { VideoPlayer } from '@/components/feed/VideoPlayer';
import type { AppDispatch, RootState } from '@/store';
import type { CommentItem, PostItem } from '@/types/social';

interface LikeUser {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
}

interface PostDetailModalProps {
  post: PostItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPostUpdated: (updated: PostItem) => void;
  onPostDeleted?: (postId: string) => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  open,
  onOpenChange,
  onPostUpdated,
  onPostDeleted,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);

  const [activePanel, setActivePanel] = useState<'comments' | 'likes'>('comments');
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [likes, setLikes] = useState<LikeUser[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [loadingLikes, setLoadingLikes] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [liveViews, setLiveViews] = useState(post?.viewsCount ?? 0);

  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [captionDraft, setCaptionDraft] = useState('');
  const [locationDraft, setLocationDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!post || !open) return;
    setActivePanel('comments');
    setMenuOpen(false);
    setEditing(false);
    setConfirmDelete(false);
    setAboutOpen(false);
    setLiveViews(post.viewsCount ?? 0);
    setLoadingComments(true);

    void apiFetch<{ comments: CommentItem[] }>(`/api/posts/${post.id}/comments`)
      .then((res) => setComments(res.comments ?? []))
      .catch(() => setComments(post.previewComments ?? []))
      .finally(() => setLoadingComments(false));

    if (post.type === 'reel' || post.media[0]?.type === 'video') {
      void apiFetch<{ viewsCount: number }>(`/api/posts/${post.id}/view`, { method: 'POST' })
        .then((res) => {
          setLiveViews(res.viewsCount);
          onPostUpdated({ ...post, viewsCount: res.viewsCount });
        })
        .catch(() => undefined);
    }

    const socket = getRealtimeSocket();
    if (!socket) return;
    const onView = (payload: { postId: string; viewsCount: number }) => {
      if (payload.postId === post.id) {
        setLiveViews(payload.viewsCount);
      }
    };
    socket.on('reel:view', onView);
    return () => {
      socket.off('reel:view', onView);
    };
  }, [post?.id, open]);

  useEffect(() => {
    if (!post || !open || activePanel !== 'likes') return;
    setLoadingLikes(true);
    void apiFetch<{ likes: LikeUser[] }>(`/api/posts/${post.id}/likes`)
      .then((res) => setLikes(res.likes ?? []))
      .catch(() => setLikes([]))
      .finally(() => setLoadingLikes(false));
  }, [post?.id, open, activePanel]);

  if (!post) return null;

  const isVideo = post.type === 'reel' || post.media[0]?.type === 'video';
  const isOwner =
    Boolean(currentUser) &&
    (currentUser?.id === post.author.id || currentUser?.username === post.author.username);

  const patchPost = async (
    payload: {
      caption?: string;
      location?: string;
      hideLikeCount?: boolean;
      commentsDisabled?: boolean;
      allowReuse?: boolean;
    },
    successMsg: string
  ) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ post: PostItem }>(`/api/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onPostUpdated(res.post);
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: successMsg, variant: 'success' }));
      return true;
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to update post',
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
    const ok = await patchPost(
      { caption: captionDraft.trim(), location: locationDraft.trim() },
      'Post updated'
    );
    if (ok) setEditing(false);
  };

  const handleDeletePost = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/posts/${post.id}`, { method: 'DELETE' });
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: 'Post deleted', variant: 'info' }));
      onPostDeleted?.(post.id);
      onOpenChange(false);
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not delete post',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLike = async () => {
    try {
      const res = await apiFetch<{ isLiked: boolean; likesCount: number }>(
        `/api/posts/${post.id}/like`,
        { method: 'POST' }
      );
      onPostUpdated({ ...post, isLiked: res.isLiked, likesCount: res.likesCount });
      if (activePanel === 'likes') {
        const likesRes = await apiFetch<{ likes: LikeUser[] }>(`/api/posts/${post.id}/likes`);
        setLikes(likesRes.likes ?? []);
      }
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not update like',
          variant: 'error',
        })
      );
    }
  };

  const handleToggleSave = async () => {
    try {
      const res = await apiFetch<{ isSaved: boolean }>(`/api/posts/${post.id}/save`, {
        method: 'POST',
      });
      onPostUpdated({ ...post, isSaved: res.isSaved });
    } catch {
      dispatch(addToast({ message: 'Could not update saved state', variant: 'error' }));
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      dispatch(addToast({ message: 'Post link copied to clipboard', variant: 'success' }));
    } catch {
      dispatch(addToast({ message: 'Ready to share post', variant: 'info' }));
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text || submittingComment || post.commentsDisabled) return;
    setSubmittingComment(true);
    try {
      const res = await apiFetch<{ comment: CommentItem }>(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      setComments((prev) => [...prev, res.comment]);
      setCommentText('');
      onPostUpdated({ ...post, commentsCount: post.commentsCount + 1 });
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not post comment',
          variant: 'error',
        })
      );
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex h-[88dvh] w-[calc(100%-1.5rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl md:flex-row">
          {/* Left Pane: Photo / Carousel / Reel Video */}
          <div className="relative flex h-[42vh] w-full items-center justify-center bg-black md:h-full md:w-[56%]">
            {isVideo ? (
              <VideoPlayer
                src={post.media[0]?.hlsUrl ?? post.media[0]?.url ?? ''}
                poster={post.media[0]?.posterUrl ?? post.media[0]?.url}
                aspectRatio={post.media[0]?.aspectRatio ?? 9 / 16}
              />
            ) : (
              <div className="w-full max-h-full overflow-hidden">
                <ImageGallery media={post.media} onDoubleTapLike={() => void handleToggleLike()} />
              </div>
            )}
          </div>

          {/* Right Pane: Insights, Likes & Comments */}
          <div className="relative flex flex-1 flex-col overflow-hidden border-t border-[var(--sw-border)] md:border-s md:border-t-0">
            {/* Header with 3-dot Menu & Close */}
            <div className="flex items-center justify-between border-b border-[var(--sw-border)] px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={post.author.avatarUrl}
                  alt={post.author.username}
                  className="h-9 w-9 rounded-full object-cover"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-sm font-semibold">{post.author.username}</span>
                    {post.author.isVerified && (
                      <BadgeCheck className="h-4 w-4 shrink-0 fill-[var(--sw-verified)] text-white" />
                    )}
                  </div>
                  {post.location && (
                    <p className="truncate text-[11px] text-[var(--sw-text-muted)]">{post.location}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Post options"
                  onClick={() => setMenuOpen(true)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--sw-bg-elevated)] text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </button>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--sw-bg-elevated)] text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Dialog.Close>
              </div>
            </div>

            {/* Insights Bar */}
            <div className="grid grid-cols-4 gap-1 border-b border-[var(--sw-border)] bg-[var(--sw-bg-elevated)]/60 px-3 py-2 text-center">
              <button
                type="button"
                onClick={() => setActivePanel('likes')}
                className={`rounded-lg py-1.5 transition-colors ${
                  activePanel === 'likes' ? 'bg-[var(--sw-surface-hover)]' : 'hover:bg-[var(--sw-surface-hover)]/60'
                }`}
              >
                <p className="text-xs font-bold">
                  {post.hideLikeCount && !isOwner ? 'Hidden' : post.likesCount.toLocaleString()}
                </p>
                <p className="text-[10px] text-[var(--sw-text-muted)]">
                  {post.hideLikeCount ? 'Likes (hidden)' : 'Likes'}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('comments')}
                className={`rounded-lg py-1.5 transition-colors ${
                  activePanel === 'comments' ? 'bg-[var(--sw-surface-hover)]' : 'hover:bg-[var(--sw-surface-hover)]/60'
                }`}
              >
                <p className="text-xs font-bold">{post.commentsCount.toLocaleString()}</p>
                <p className="text-[10px] text-[var(--sw-text-muted)]">Comments</p>
              </button>
              <div className="rounded-lg py-1.5">
                <p className="flex items-center justify-center gap-1 text-xs font-bold">
                  <Eye className="h-3 w-3 text-[var(--sw-sky)]" />
                  {liveViews.toLocaleString()}
                </p>
                <p className="text-[10px] text-[var(--sw-text-muted)]">Live Views</p>
              </div>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="rounded-lg py-1.5 hover:bg-[var(--sw-surface-hover)]/60"
              >
                <p className="flex items-center justify-center text-xs font-bold">
                  <Send className="h-3.5 w-3.5" />
                </p>
                <p className="text-[10px] text-[var(--sw-text-muted)]">Share</p>
              </button>
            </div>

            {/* Inline Edit Form */}
            {editing && (
              <form onSubmit={handleSaveEdit} className="space-y-2 border-b border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] p-4">
                <input
                  type="text"
                  value={locationDraft}
                  onChange={(e) => setLocationDraft(e.target.value)}
                  placeholder="Location (optional)"
                  className="w-full rounded-lg border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3 py-1.5 text-xs outline-none focus:border-[var(--sw-accent)]"
                />
                <textarea
                  rows={2}
                  value={captionDraft}
                  onChange={(e) => setCaptionDraft(e.target.value)}
                  placeholder="Write a caption..."
                  className="w-full resize-none rounded-lg border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3 py-1.5 text-xs outline-none focus:border-[var(--sw-accent)]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="rounded-lg border border-[var(--sw-border)] px-3 py-1 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--sw-accent)] px-3 py-1 text-xs font-semibold text-white"
                  >
                    {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                    Save
                  </button>
                </div>
              </form>
            )}

            {/* Delete Confirmation */}
            {confirmDelete && (
              <div className="border-b border-red-500/30 bg-red-500/10 p-4 text-xs">
                <p className="font-semibold text-red-400">Delete this post permanently?</p>
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-[var(--sw-border)] px-3 py-1"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeletePost()}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1 font-semibold text-white"
                  >
                    {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                    Delete
                  </button>
                </div>
              </div>
            )}

            {/* About This Account Card */}
            {aboutOpen && (
              <div className="border-b border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold">About this account</span>
                  <button
                    type="button"
                    onClick={() => setAboutOpen(false)}
                    className="text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
                  >
                    Close
                  </button>
                </div>
                <p className="mt-1.5 text-[var(--sw-text-secondary)]">
                  @{post.author.username} ({post.author.fullName})
                </p>
                <p className="mt-1 text-[var(--sw-text-muted)]">
                  {post.author.postsCount ?? 0} posts • {(post.author.followersCount ?? 0).toLocaleString()} followers
                </p>
              </div>
            )}

            {/* Scrollable Comments or Likes List */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              {activePanel === 'comments' ? (
                <>
                  {post.caption && (
                    <div className="flex items-start gap-2.5 border-b border-[var(--sw-border)] pb-3 text-sm">
                      <img
                        src={post.author.avatarUrl}
                        alt={post.author.username}
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                      />
                      <div>
                        <span className="font-semibold me-1.5">{post.author.username}</span>
                        <span className="text-[var(--sw-text-secondary)]">{post.caption}</span>
                        <p className="mt-1 text-[11px] text-[var(--sw-text-muted)]">{post.createdAt}</p>
                      </div>
                    </div>
                  )}

                  {post.commentsDisabled ? (
                    <p className="py-8 text-center text-xs text-[var(--sw-text-muted)]">
                      Commenting is turned off for this post.
                    </p>
                  ) : loadingComments ? (
                    <div className="flex justify-center py-6">
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--sw-text-muted)]" />
                    </div>
                  ) : comments.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--sw-text-muted)]">
                      No comments yet. Start the conversation.
                    </p>
                  ) : (
                    comments.map((c) => (
                      <div key={c.id} className="flex items-start gap-2.5 text-sm">
                        <img
                          src={c.author.avatarUrl}
                          alt={c.author.username}
                          className="h-7 w-7 shrink-0 rounded-full object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold me-1.5">{c.author.username}</span>
                          <span className="text-[var(--sw-text-secondary)]">{c.text}</span>
                          <p className="mt-0.5 text-[11px] text-[var(--sw-text-muted)]">{c.createdAt}</p>
                        </div>
                      </div>
                    ))
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs font-semibold text-[var(--sw-text-secondary)]">Liked by</p>
                  {loadingLikes ? (
                    <div className="flex justify-center py-6">
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--sw-text-muted)]" />
                    </div>
                  ) : likes.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--sw-text-muted)]">No likes yet.</p>
                  ) : (
                    likes.map((u) => (
                      <div key={u.id} className="flex items-center gap-3 py-1">
                        <img src={u.avatarUrl} alt={u.username} className="h-9 w-9 rounded-full object-cover" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-sm font-semibold">{u.username}</span>
                            {u.isVerified && (
                              <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[var(--sw-verified)] text-white" />
                            )}
                          </div>
                          <p className="truncate text-xs text-[var(--sw-text-muted)]">{u.fullName}</p>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}
            </div>

            {/* Action Bar + Add Comment */}
            <div className="border-t border-[var(--sw-border)] px-4 py-2.5">
              <div className="flex items-center justify-between pb-2">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => void handleToggleLike()}
                    className="transition-transform active:scale-90"
                    aria-label="Like"
                  >
                    <Heart
                      className={`h-5 w-5 ${
                        post.isLiked ? 'fill-[var(--sw-like)] text-[var(--sw-like)]' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePanel('comments')}
                    aria-label="Comments"
                  >
                    <MessageCircle className="h-5 w-5" />
                  </button>
                  <button type="button" onClick={() => void handleShare()} aria-label="Share">
                    <Send className="h-5 w-5" />
                  </button>
                </div>
                <button type="button" onClick={() => void handleToggleSave()} aria-label="Save">
                  <Bookmark
                    className={`h-5 w-5 ${
                      post.isSaved ? 'fill-[var(--sw-accent)] text-[var(--sw-accent)]' : ''
                    }`}
                  />
                </button>
              </div>

              {!post.commentsDisabled && (
                <form onSubmit={handleAddComment} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add a comment..."
                    className="flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--sw-text-muted)]"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim() || submittingComment}
                    className="text-xs font-semibold text-[var(--sw-accent)] disabled:opacity-40"
                  >
                    {submittingComment ? 'Posting...' : 'Post'}
                  </button>
                </form>
              )}
            </div>

            {/* Swaya 3-Dot Post Options Overlay */}
            {menuOpen && (
              <div
                onClick={() => setMenuOpen(false)}
                className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xs overflow-hidden rounded-2xl bg-zinc-900 text-center text-sm text-white shadow-2xl divide-y divide-zinc-800"
                >
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(true);
                      }}
                      className="w-full py-3.5 font-semibold text-rose-500 hover:bg-zinc-800/70"
                    >
                      Delete
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setCaptionDraft(post.caption ?? '');
                        setLocationDraft(post.location ?? '');
                        setEditing(true);
                      }}
                      className="w-full py-3.5 hover:bg-zinc-800/70"
                    >
                      Edit
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        const nextHide = !post.hideLikeCount;
                        void patchPost(
                          { hideLikeCount: nextHide },
                          nextHide ? 'Like count hidden to others' : 'Like count visible to others'
                        );
                      }}
                      className="w-full py-3.5 hover:bg-zinc-800/70"
                    >
                      {post.hideLikeCount ? 'Unhide like count' : 'Hide like count to others'}
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        const nextDisabled = !post.commentsDisabled;
                        void patchPost(
                          { commentsDisabled: nextDisabled },
                          nextDisabled ? 'Commenting turned off' : 'Commenting turned on'
                        );
                      }}
                      className="w-full py-3.5 hover:bg-zinc-800/70"
                    >
                      {post.commentsDisabled ? 'Turn on commenting' : 'Turn off commenting'}
                    </button>
                  )}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        const nextReuse = post.allowReuse === false;
                        void patchPost(
                          { allowReuse: nextReuse },
                          nextReuse ? 'Reuse & remixing turned on' : 'Reuse turned off for this post'
                        );
                      }}
                      className="w-full py-3.5 hover:bg-zinc-800/70"
                    >
                      {post.allowReuse === false ? 'Turn on reuse' : 'Turn off reuse'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenChange(false);
                      navigate(`/?post=${post.id}`);
                    }}
                    className="w-full py-3.5 hover:bg-zinc-800/70"
                  >
                    Go to post
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setAboutOpen(true);
                    }}
                    className="w-full py-3.5 hover:bg-zinc-800/70"
                  >
                    About this account
                  </button>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    className="w-full py-3.5 text-zinc-300 hover:bg-zinc-800/70"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
