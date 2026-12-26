import mongoose from 'mongoose';
import { CommentModel } from '../models/Comment.js';
import { LikeModel } from '../models/Like.js';
import { FollowModel } from '../models/Follow.js';

export function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const diffSec = Math.max(1, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export async function hydratePosts(
  posts: Array<Record<string, unknown>>,
  viewerId?: string
) {
  if (posts.length === 0) return [];
  const postIds = posts.map((p) => p._id as mongoose.Types.ObjectId);
  const authorIds = posts.map((p) => {
    const a = p.authorId as Record<string, unknown>;
    return (a?._id ?? a) as mongoose.Types.ObjectId;
  });

  const [likedDocs, followDocs, commentDocs] = await Promise.all([
    viewerId
      ? LikeModel.find({
          userId: viewerId,
          targetType: { $in: ['post', 'reel'] },
          targetId: { $in: postIds },
        }).lean()
      : [],
    viewerId
      ? FollowModel.find({
          followerId: viewerId,
          followingId: { $in: authorIds },
          status: 'accepted',
        }).lean()
      : [],
    CommentModel.find({ postId: { $in: postIds }, parentCommentId: null })
      .sort({ createdAt: -1 })
      .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
      .lean(),
  ]);

  const likedSet = new Set(likedDocs.map((l) => String(l.targetId)));
  const followingSet = new Set(followDocs.map((f) => String(f.followingId)));
  const commentsByPost = new Map<string, Array<Record<string, unknown>>>();

  for (const c of commentDocs) {
    const key = String(c.postId);
    const list = commentsByPost.get(key) ?? [];
    if (list.length < 3) {
      const cAuthor = (c.authorId ?? {}) as Record<string, unknown>;
      list.push({
        id: String(c._id),
        postId: key,
        text: c.text,
        createdAt: formatRelativeTime(c.createdAt as Date),
        likesCount: c.likesCount ?? 0,
        isLiked: false,
        author: {
          id: String(cAuthor._id ?? ''),
          username: cAuthor.username ?? 'user',
          fullName: cAuthor.fullName ?? 'SWAYA User',
          avatarUrl: cAuthor.avatarUrl ?? '',
          isVerified: Boolean(cAuthor.isVerified),
          isFollowing: false,
          isOnline: Boolean(cAuthor.isOnline),
        },
      });
      commentsByPost.set(key, list);
    }
  }

  return posts.map((p) => {
    const author = (p.authorId ?? {}) as Record<string, unknown>;
    const authorIdStr = String(author._id ?? '');
    const savedBy = Array.isArray(p.savedBy) ? p.savedBy.map(String) : [];
    const mediaList = Array.isArray(p.media) ? p.media : [];

    return {
      id: String(p._id),
      type: p.type ?? 'post',
      location: p.location ?? undefined,
      audioTrack: p.audioTrack ?? undefined,
      caption: p.caption ?? '',
      hashtags: p.hashtags ?? [],
      likesCount: p.likesCount ?? 0,
      commentsCount: p.commentsCount ?? 0,
      viewsCount: p.viewsCount ?? 0,
      isLiked: likedSet.has(String(p._id)),
      isSaved: viewerId ? savedBy.includes(viewerId) : false,
      hideLikeCount: Boolean(p.hideLikeCount),
      commentsDisabled: Boolean(p.commentsDisabled),
      allowReuse: p.allowReuse !== false,
      createdAt: formatRelativeTime(p.createdAt as Date),
      author: {
        id: authorIdStr,
        username: author.username ?? 'user',
        fullName: author.fullName ?? 'SWAYA User',
        avatarUrl: author.avatarUrl ?? '',
        isVerified: Boolean(author.isVerified),
        isFollowing: followingSet.has(authorIdStr),
        isOnline: Boolean(author.isOnline),
        bio: author.bio ?? '',
        followersCount: author.followersCount ?? 0,
        followingCount: author.followingCount ?? 0,
        postsCount: author.postsCount ?? 0,
      },
      media: mediaList.map((m: Record<string, unknown>, idx: number) => ({
        id: `${String(p._id)}-m-${idx}`,
        type: m.type ?? 'image',
        url: m.url,
        posterUrl: m.thumbnailUrl ?? undefined,
        hlsUrl: m.hlsUrl ?? undefined,
        aspectRatio: m.aspectRatio ?? 4 / 5,
        alt: m.alt ?? p.caption ?? 'SWAYA post',
      })),
      previewComments: (commentsByPost.get(String(p._id)) ?? []).reverse(),
    };
  });
}
