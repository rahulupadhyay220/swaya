import { GraphQLError } from 'graphql';
import { UserModel } from '../models/User.js';
import { PostModel } from '../models/Post.js';
import { StoryModel } from '../models/Story.js';
import { LikeModel } from '../models/Like.js';
import { CommentModel } from '../models/Comment.js';
import { FollowModel } from '../models/Follow.js';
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
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
        .lean();
      return hydratePosts(raw as unknown as Array<Record<string, unknown>>, viewerId);
    },

    stories: async (_: unknown, __: unknown, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const active = await StoryModel.find({ expiresAt: { $gt: new Date() } })
        .sort({ createdAt: 1 })
        .populate('authorId', 'username fullName avatarUrl isVerified isOnline')
        .lean();

      const grouped = new Map<
        string,
        { id: string; user: Record<string, unknown>; hasUnseen: boolean; slides: Array<Record<string, unknown>> }
      >();

      for (const st of active) {
        const author = (st.authorId ?? {}) as unknown as Record<string, unknown>;
        const authorId = String(author._id ?? '');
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
      const post = await PostModel.findById(postId);
      if (!post) throw new Error('Post not found');
      const targetType = post.type === 'reel' ? 'reel' : 'post';
      const existing = await LikeModel.findOne({ userId: viewerId, targetType, targetId: post._id });
      let isLiked = false;
      if (existing) {
        await existing.deleteOne();
        post.likesCount = Math.max(0, post.likesCount - 1);
      } else {
        await LikeModel.create({ userId: viewerId, targetType, targetId: post._id });
        post.likesCount += 1;
        isLiked = true;
      }
      await post.save();
      return { id: String(post._id), isLiked, likesCount: post.likesCount };
    },

    savePost: async (_: unknown, { postId }: { postId: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const post = await PostModel.findById(postId);
      if (!post) throw new Error('Post not found');
      const saved = post.savedBy.some((id: unknown) => String(id) === viewerId);
      if (saved) {
        await PostModel.updateOne({ _id: post._id }, { $pull: { savedBy: viewerId } });
        return { id: String(post._id), isSaved: false };
      }
      await PostModel.updateOne({ _id: post._id }, { $addToSet: { savedBy: viewerId } });
      return { id: String(post._id), isSaved: true };
    },

    followUser: async (_: unknown, { userId }: { userId: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const existing = await FollowModel.findOne({ followerId: viewerId, followingId: userId });
      if (existing) {
        await existing.deleteOne();
        await UserModel.updateOne({ _id: userId }, { $inc: { followersCount: -1 } });
        return { id: userId, isFollowing: false };
      }
      await FollowModel.create({ followerId: viewerId, followingId: userId });
      await UserModel.updateOne({ _id: userId }, { $inc: { followersCount: 1 } });
      return { id: userId, isFollowing: true };
    },

    addComment: async (_: unknown, { postId, text }: { postId: string; text: string }, ctx: GqlContext) => {
      const viewerId = await requireViewerId(ctx);
      const post = await PostModel.findById(postId);
      if (!post) throw new Error('Post not found');
      const created = await CommentModel.create({ postId: post._id, authorId: viewerId, text });
      post.commentsCount += 1;
      await post.save();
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
          username: author?.username ?? 'aria.vance',
          fullName: author?.fullName ?? 'Aria Vance',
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
      const created = await PostModel.create({
        authorId: viewerId,
        type: 'post',
        media: [{ type: 'image', url: args.mediaUrl, aspectRatio: args.aspectRatio ?? 1, alt: args.caption || 'SWAYA post' }],
        caption: args.caption,
        hashtags,
        location: args.location ?? 'San Francisco, CA',
      });
      await UserModel.updateOne({ _id: viewerId }, { $inc: { postsCount: 1 } });
      const populated = await PostModel.findById(created._id)
        .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
        .lean();
      const [post] = await hydratePosts([populated as unknown as Record<string, unknown>], viewerId);
      return post;
    },
  },
};
