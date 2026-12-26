import { GraphQLError } from 'graphql';
import { UserModel } from '../models/User.js';
import { PostModel } from '../models/Post.js';
import { StoryModel } from '../models/Story.js';
import { CommentModel } from '../models/Comment.js';
import { FollowModel } from '../models/Follow.js';
import { getRedis } from '../config/redis.js';
import { enqueueNotification } from '../workers/queues.js';
import {
  incrementCommentCountFast,
  overlayCounterDeltas,
  togglePostLikeFast,
} from '../services/counters.js';
import { formatRelativeTime, hydratePosts } from '../utils/formatPost.js';

interface GqlContext {
  userId?: string;
}

async function requireViewerId(ctx: GqlContext): Promise<string> {
  if (!ctx.userId) {
    throw new GraphQLError('Authentication required', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  const exists = await UserModel.exists({ _id: ctx.userId });
  if (!exists) {
    throw new GraphQLError('Authenticated user not found', {
      extensions: { code: 'UNAUTHENTICATED' },
    });
  }
  return ctx.userId;
}

export const resolvers = {
  Query: {
    feed: async (_: unknown, args: { offset?: number; limit?: number }, ctx: GqlContext) => {
      const offset = args.offset ?? 0;
      const limit = args.limit ?? 10;
      const viewerId = await requireViewerId(ctx);
      const raw = await PostModel.find({ isArchived: false })
        .read('secondaryPreferred')
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
        .lean();
      const hydrated = await hydratePosts(raw as unknown as Array<Record<string, unknown>>, viewerId);
      return overlayCounterDeltas(hydrated);
    },

    stories: async (_: unknown, __: unknown, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const active = await StoryModel.find({
        isArchived: false,
        expiresAt: { $gt: new Date() },
      })
        .sort({ createdAt: 1 })
        .populate('authorId', 'username fullName avatarUrl isVerified isOnline storySettings')
        .lean();

      const grouped = new Map<
        string,
        { id: string; user: Record<string, unknown>; hasUnseen: boolean; slides: Array<Record<string, unknown>> }
      >();

      for (const st of active) {
        const author = (st.authorId ?? {}) as unknown as Record<string, unknown>;
        const authorId = String(author._id ?? '');
        const storySettings = (author.storySettings ?? {}) as {
          hiddenFromUserIds?: unknown[];
          closeFriendsUserIds?: unknown[];
        };
        const hiddenIds = (storySettings.hiddenFromUserIds ?? []).map(String);
        const closeFriendIds = (storySettings.closeFriendsUserIds ?? []).map(String);
        if (viewerId !== authorId) {
          if (hiddenIds.includes(viewerId)) continue;
          if ((st as { audience?: string }).audience === 'close_friends' && !closeFriendIds.includes(viewerId)) {
            continue;
          }
        }
        const viewers = Array.isArray(st.viewers) ? st.viewers.map(String) : [];
        const entry = grouped.get(authorId) ?? {
          id: `st-${authorId}`,
          user: {
            id: authorId,
            username: author.username ?? 'user',
            fullName: author.fullName ?? 'SWAYA User',
            avatarUrl: author.avatarUrl ?? '',
            isVerified: Boolean(author.isVerified),
            isFollowing: false,
            isOnline: Boolean(author.isOnline),
          },
          hasUnseen: false,
          slides: [],
        };
        if (viewerId && !viewers.includes(viewerId)) entry.hasUnseen = true;
        entry.slides.push({
          id: String(st._id),
          mediaUrl: st.mediaUrl,
          type: st.mediaType ?? 'image',
          durationMs: 4500,
          createdAt: formatRelativeTime(st.createdAt as Date),
        });
        grouped.set(authorId, entry);
      }
      return Array.from(grouped.values());
    },

    suggestedUsers: async (_: unknown, __: unknown, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const users = await UserModel.find(viewerId ? { _id: { $ne: viewerId } } : {}).limit(6).lean();
      const follows = viewerId ? await FollowModel.find({ followerId: viewerId }).lean() : [];
      const followingSet = new Set(follows.map((f) => String(f.followingId)));
      return users.map((u) => ({
        id: String(u._id),
        username: u.username,
        fullName: u.fullName,
        avatarUrl: u.avatarUrl,
        isVerified: Boolean(u.isVerified),
        isFollowing: followingSet.has(String(u._id)),
        isOnline: Boolean(u.isOnline),
        bio: u.bio,
        followersCount: u.followersCount,
        followingCount: u.followingCount,
        postsCount: u.postsCount,
      }));
    },
  },

  Mutation: {
    likePost: async (_: unknown, { postId }: { postId: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const post = await PostModel.findById(postId).select('authorId type likesCount').lean<{
        authorId: unknown;
        type?: 'post' | 'reel';
        likesCount?: number;
      }>();
      if (!post) throw new Error('Post not found');
      const targetType = post.type === 'reel' ? 'reel' : 'post';
      const result = await togglePostLikeFast({
        postId,
        userId: viewerId,
        postType: targetType,
        dbLikesCount: post.likesCount ?? 0,
      });
      if (result.isLiked && String(post.authorId) !== viewerId) {
        void enqueueNotification({
          recipientId: String(post.authorId),
          actorId: viewerId,
          type: 'like',
          entityId: postId,
          message: `liked your ${targetType}.`,
        });
      }
      return { id: postId, isLiked: result.isLiked, likesCount: result.likesCount };
    },

    savePost: async (_: unknown, { postId }: { postId: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const post = await PostModel.findById(postId);
      if (!post) throw new Error('Post not found');
      const saved = post.savedBy.some((id: unknown) => String(id) === viewerId);
      if (saved) {
        await PostModel.updateOne({ _id: post._id }, { $pull: { savedBy: viewerId } });
      } else {
        await PostModel.updateOne({ _id: post._id }, { $addToSet: { savedBy: viewerId } });
      }
      const redis = getRedis();
      if (redis) {
        const keys = await redis.keys('feed:*').catch(() => []);
        if (keys.length > 0) await redis.del(...keys).catch(() => undefined);
      }
      return { id: String(post._id), isSaved: !saved };
    },

    followUser: async (_: unknown, { userId }: { userId: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      if (userId === viewerId) {
        throw new Error('You cannot follow your own account');
      }
      const existing = await FollowModel.findOne({ followerId: viewerId, followingId: userId });
      if (existing) {
        await existing.deleteOne();
        await UserModel.updateOne({ _id: userId }, { $inc: { followersCount: -1 } });
        await UserModel.updateOne({ _id: viewerId }, { $inc: { followingCount: -1 } });
        return { id: userId, isFollowing: false };
      }
      await FollowModel.create({ followerId: viewerId, followingId: userId });
      await UserModel.updateOne({ _id: userId }, { $inc: { followersCount: 1 } });
      await UserModel.updateOne({ _id: viewerId }, { $inc: { followingCount: 1 } });
      return { id: userId, isFollowing: true };
    },

    addComment: async (_: unknown, { postId, text }: { postId: string; text: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const post = await PostModel.findById(postId);
      if (!post) throw new Error('Post not found');
      const created = await CommentModel.create({ postId: post._id, authorId: viewerId, text });
      await incrementCommentCountFast(postId);
      if (String(post.authorId) !== viewerId) {
        void enqueueNotification({
          recipientId: String(post.authorId),
          actorId: viewerId,
          type: 'comment',
          entityId: postId,
          message: `commented: "${text.slice(0, 60)}"`,
        });
      }
      const author = await UserModel.findById(viewerId).lean<{
        username?: string;
        fullName?: string;
        avatarUrl?: string;
        isVerified?: boolean;
      }>();
      return {
        id: String(created._id),
        postId,
        text: created.text,
        createdAt: 'Just now',
        likesCount: 0,
        isLiked: false,
        author: {
          id: viewerId,
          username: author?.username ?? 'unknown',
          fullName: author?.fullName ?? 'Swaya User',
          avatarUrl: author?.avatarUrl ?? '',
          isVerified: Boolean(author?.isVerified),
          isFollowing: false,
        },
      };
    },

    createPost: async (
      _: unknown,
      args: { caption: string; mediaUrl: string; aspectRatio?: number; location?: string },
      ctx: GqlContext
    ) => {
      const viewerId = await requireViewerId(ctx);
      const hashtags = Array.from(args.caption.matchAll(/#([a-zA-Z0-9_]+)/g)).map((m) => m[1].toLowerCase());
      const mentions = Array.from(args.caption.matchAll(/@([a-zA-Z0-9._]+)/g)).map((m) => m[1].toLowerCase());
      const created = await PostModel.create({
        authorId: viewerId,
        type: 'post',
        media: [{ type: 'image', url: args.mediaUrl, aspectRatio: args.aspectRatio ?? 1, alt: args.caption || 'SWAYA post' }],
        caption: args.caption,
        hashtags,
        mentions,
        location: args.location?.trim() || undefined,
      });
      await UserModel.updateOne({ _id: viewerId }, { $inc: { postsCount: 1 } });
      const redis = getRedis();
      if (redis) {
        const keys = await redis.keys('feed:*').catch(() => []);
        if (keys.length > 0) await redis.del(...keys).catch(() => undefined);
      }
      const populated = await PostModel.findById(created._id)
        .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
        .lean();
      const [post] = await hydratePosts([populated as unknown as Record<string, unknown>], viewerId);
      return post;
    },
  },
};
