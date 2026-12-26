import React, { useCallback } from 'react';
import { useMutation } from '@apollo/client';
import { ErrorBoundary } from 'react-error-boundary';
import { useDispatch, useSelector } from 'react-redux';
import { BadgeCheck } from 'lucide-react';
import { FOLLOW_USER, LIKE_POST, SAVE_POST } from '@/graphql/operations';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';
import type { PostItem } from '@/types/social';
import { UserHeader } from './UserHeader';
import { ImageGallery } from './ImageGallery';
import { VideoPlayer } from './VideoPlayer';
import { PostActions } from './PostActions';
import { TextContent } from './TextContent';
import { CommentSection } from './CommentSection';

interface PostCardProps {
  post: PostItem;
}

function formatStat(n?: number): string {
  if (!n) return '0';
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
}

export const PostCard: React.FC<PostCardProps> = React.memo(({ post }) => {
  const dispatch = useDispatch<AppDispatch>();
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);
  const isOwnPost =
    Boolean(currentUser) &&
    (currentUser?.id === post.author.id || currentUser?.username === post.author.username);
  const [likePost] = useMutation(LIKE_POST);
  const [savePost] = useMutation(SAVE_POST);
  const [followUser] = useMutation(FOLLOW_USER);

  const handleToggleLike = useCallback(async () => {
    const nextLiked = !post.isLiked;
    const nextCount = Math.max(0, post.likesCount + (nextLiked ? 1 : -1));
    try {
      await likePost({
        variables: { postId: post.id },
        optimisticResponse: {
          likePost: {
            __typename: 'Post',
            id: post.id,
            isLiked: nextLiked,
            likesCount: nextCount,
          },
        },
      });
    } catch {
      dispatch(addToast({ message: 'Failed to update like. Rolled back.', variant: 'error' }));
    }
  }, [likePost, post.id, post.isLiked, post.likesCount, dispatch]);

  const handleDoubleTapLike = useCallback(() => {
    if (!post.isLiked) {
      void handleToggleLike();
    }
  }, [handleToggleLike, post.isLiked]);

  const handleToggleSave = useCallback(async () => {
    try {
      await savePost({
        variables: { postId: post.id },
        optimisticResponse: {
          savePost: {
            __typename: 'Post',
            id: post.id,
            isSaved: !post.isSaved,
          },
        },
      });
    } catch {
      dispatch(addToast({ message: 'Failed to save post', variant: 'error' }));
    }
  }, [savePost, post.id, post.isSaved, dispatch]);

  const handleToggleFollow = useCallback(async () => {
    if (isOwnPost) return;
    try {
      await followUser({
        variables: { userId: post.author.id },
        optimisticResponse: {
          followUser: {
            __typename: 'User',
            id: post.author.id,
            isFollowing: !post.author.isFollowing,
          },
        },
      });
    } catch {
      dispatch(addToast({ message: 'Failed to update follow status', variant: 'error' }));
    }
  }, [followUser, post.author.id, post.author.isFollowing, dispatch, isOwnPost]);

  const firstMedia = post.media[0];

  return (
    <article className="swaya-card p-4 sm:p-5">
      <div className="flex flex-col gap-5 md:flex-row-reverse md:items-start">
        {/* Right Side: User Account Description, Stats & Post Description */}
        <div className="flex w-full shrink-0 flex-col justify-between gap-4 md:w-[290px] lg:w-[320px]">
          <div>
            <UserHeader post={post} />

            {/* Account Bio + Followers / Following / Posts */}
            <div className="mt-1 rounded-xl border border-[var(--sw-border-subtle)] bg-[var(--sw-bg-elevated)]/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="truncate text-xs font-semibold text-[var(--sw-text)]">
                    @{post.author.username}
                  </span>
                  {post.author.isVerified && (
                    <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[var(--sw-verified)] text-white" />
                  )}
                </div>

                {!isOwnPost && (
                  <button
                    type="button"
                    onClick={() => void handleToggleFollow()}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                      post.author.isFollowing
                        ? 'border border-[var(--sw-border)] text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
                        : 'bg-[var(--sw-accent)] text-[var(--sw-accent-ink)] hover:bg-[var(--sw-accent-hover)]'
                    }`}
                  >
                    {post.author.isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>

              {post.author.bio && (
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--sw-text-secondary)]">
                  {post.author.bio}
                </p>
              )}

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--sw-border-subtle)] pt-2.5 text-center">
                <div>
                  <p className="text-xs font-bold text-[var(--sw-text)]">
                    {formatStat(post.author.postsCount)}
                  </p>
                  <p className="text-[10px] text-[var(--sw-text-muted)]">Posts</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--sw-text)]">
                    {formatStat(post.author.followersCount)}
                  </p>
                  <p className="text-[10px] text-[var(--sw-text-muted)]">Followers</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--sw-text)]">
                    {formatStat(post.author.followingCount)}
                  </p>
                  <p className="text-[10px] text-[var(--sw-text-muted)]">Following</p>
                </div>
              </div>
            </div>

            {/* Post Description */}
            <div className="mt-3 border-t border-[var(--sw-border-subtle)] pt-2">
              <TextContent username={post.author.username} caption={post.caption} />
            </div>
          </div>
        </div>

        {/* Left Side: Post Media + Actions & Comments below it */}
        <div className="min-w-0 flex-1">
          <ErrorBoundary
            fallback={
              <div className="flex aspect-[4/5] items-center justify-center rounded-2xl bg-[var(--sw-bg-elevated)] text-sm text-[var(--sw-text-secondary)]">
                Media unavailable
              </div>
            }
          >
            {firstMedia?.type === 'video' ? (
              <VideoPlayer
                src={firstMedia.hlsUrl ?? firstMedia.url}
                poster={firstMedia.posterUrl}
                aspectRatio={firstMedia.aspectRatio}
              />
            ) : (
              <ImageGallery media={post.media} onDoubleTapLike={handleDoubleTapLike} />
            )}
          </ErrorBoundary>

          {/* Actions & Comments below the post */}
          <div>
            <PostActions
              post={post}
              onToggleLike={() => void handleToggleLike()}
              onToggleSave={() => void handleToggleSave()}
            />
            <CommentSection post={post} />
          </div>
        </div>
      </div>
    </article>
  );
});
PostCard.displayName = 'PostCard';
