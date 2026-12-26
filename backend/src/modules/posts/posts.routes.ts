import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { PostModel } from '../../models/Post.js';
import { LikeModel } from '../../models/Like.js';
import { CommentModel } from '../../models/Comment.js';
import { FollowModel } from '../../models/Follow.js';
import { UserModel } from '../../models/User.js';
import { NotificationModel } from '../../models/Notification.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { enqueueMediaTranscode } from '../../workers/queues.js';
import { formatRelativeTime, hydratePosts } from '../../utils/formatPost.js';

export const postsRouter = Router();

const createPostSchema = z.object({
  type: z.enum(['post', 'reel']).default('post'),
  caption: z.string().max(2200).default(''),
  mediaUrl: z.string().min(1),
  thumbnailUrl: z.string().optional(),
  objectKey: z.string().optional(),
  aspectRatio: z.number().min(0.4).max(2.5).default(4 / 5),
  location: z.string().max(120).optional(),
  audioTrack: z.string().max(120).optional(),
});

// Cursor-based Home Feed (/api/feed or /api/posts)
postsRouter.get('/', optionalAuth, async (req: AuthRequest, res) => {
  const limit = Math.min(Number(req.query.limit ?? 15), 50);
  const cursor = typeof req.query.cursor === 'string' && mongoose.isValidObjectId(req.query.cursor)
    ? req.query.cursor
    : undefined;
  const tab = req.query.tab === 'following' ? 'following' : 'latest';
  const typeFilter = req.query.type === 'reel' ? 'reel' : undefined;

  const filter: Record<string, unknown> = { isArchived: false };
  if (typeFilter) filter.type = typeFilter;
  if (cursor) filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };

  if (tab === 'following' && req.userId) {
    const follows = await FollowModel.find({ followerId: req.userId, status: 'accepted' }).lean();
    filter.authorId = { $in: follows.map((f) => f.followingId) };
  }

  const raw = await PostModel.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();

  const hasMore = raw.length > limit;
  const slice = hasMore ? raw.slice(0, limit) : raw;
  const posts = await hydratePosts(slice as unknown as Array<Record<string, unknown>>, req.userId);
  const nextCursor = hasMore ? String(slice[slice.length - 1]._id) : null;

  res.json({ posts, nextCursor });
});

postsRouter.post('/', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const hashtags = Array.from(parsed.data.caption.matchAll(/#([a-zA-Z0-9_]+)/g)).map((m) => m[1].toLowerCase());
  const mentions = Array.from(parsed.data.caption.matchAll(/@([a-zA-Z0-9._]+)/g)).map((m) => m[1].toLowerCase());
  const isVideo = parsed.data.type === 'reel' || parsed.data.mediaUrl.endsWith('.m3u8');

  const created = await PostModel.create({
    authorId: req.userId!,
    type: parsed.data.type,
    media: [
      {
        type: isVideo ? 'video' : 'image',
        url: parsed.data.mediaUrl,
        thumbnailUrl: parsed.data.thumbnailUrl,
        hlsUrl: isVideo ? parsed.data.mediaUrl : undefined,
        aspectRatio: parsed.data.aspectRatio,
        alt: parsed.data.caption || 'SWAYA post',
      },
    ],
    videoUrl: isVideo ? parsed.data.mediaUrl : undefined,
    thumbnailUrl: parsed.data.thumbnailUrl,
    caption: parsed.data.caption,
    hashtags,
    mentions,
    location: parsed.data.location,
    audioTrack: parsed.data.audioTrack,
  });

  await UserModel.updateOne({ _id: req.userId }, { $inc: { postsCount: 1 } });

  if (parsed.data.objectKey) {
    await enqueueMediaTranscode(String(created._id), parsed.data.objectKey);
  }

  const populated = await PostModel.findById(created._id)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();
  const [post] = await hydratePosts([populated as unknown as Record<string, unknown>], req.userId);
  res.status(201).json({ post });
});

postsRouter.post('/:id/like', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const postId = String(req.params.id);
  const userId = req.userId!;
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ error: 'Invalid post ID' });
    return;
  }

  const post = await PostModel.findById(postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const targetType = post.type === 'reel' ? 'reel' : 'post';
  const existing = await LikeModel.findOne({ userId, targetType, targetId: post._id });

  if (existing) {
    await existing.deleteOne();
    post.likesCount = Math.max(0, post.likesCount - 1);
    await post.save();
    res.json({ postId, isLiked: false, likesCount: post.likesCount });
    return;
  }

  await LikeModel.create({ userId, targetType, targetId: post._id });
  post.likesCount += 1;
  await post.save();

  if (String(post.authorId) !== userId) {
    await NotificationModel.create({
      recipientId: post.authorId,
      actorId: userId,
      type: 'like',
      entityId: post._id,
      message: `liked your ${post.type}.`,
    });
  }

  res.json({ postId, isLiked: true, likesCount: post.likesCount });
});

postsRouter.post('/:id/save', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const postId = String(req.params.id);
  const userId = req.userId!;
  const post = await PostModel.findById(postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const alreadySaved = post.savedBy.some((id: unknown) => String(id) === userId);
  if (alreadySaved) {
    await PostModel.updateOne({ _id: post._id }, { $pull: { savedBy: userId } });
    res.json({ postId, isSaved: false });
    return;
  }
  await PostModel.updateOne({ _id: post._id }, { $addToSet: { savedBy: userId } });
  res.json({ postId, isSaved: true });
});

postsRouter.get('/:id/comments', async (req, res) => {
  const postId = String(req.params.id);
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ error: 'Invalid post ID' });
    return;
  }
  const comments = await CommentModel.find({ postId })
    .sort({ createdAt: 1 })
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline')
    .lean();

  res.json({
    comments: comments.map((c) => {
      const a = (c.authorId ?? {}) as unknown as Record<string, unknown>;
      return {
        id: String(c._id),
        postId: String(c.postId),
        text: c.text,
        parentCommentId: c.parentCommentId ? String(c.parentCommentId) : null,
        likesCount: c.likesCount ?? 0,
        isLiked: false,
        createdAt: formatRelativeTime(c.createdAt as Date),
        author: {
          id: String(a._id ?? ''),
          username: a.username ?? 'user',
          fullName: a.fullName ?? 'SWAYA User',
          avatarUrl: a.avatarUrl ?? '',
          isVerified: Boolean(a.isVerified),
          isFollowing: false,
        },
      };
    }),
  });
});

postsRouter.post('/:id/comments', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const postId = String(req.params.id);
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const parentCommentId = req.body?.parentCommentId ?? null;
  if (!text) {
    res.status(400).json({ error: 'Comment text is required' });
    return;
  }

  const post = await PostModel.findById(postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const created = await CommentModel.create({
    postId: post._id,
    authorId: req.userId!,
    text,
    parentCommentId,
  });

  post.commentsCount += 1;
  await post.save();

  if (String(post.authorId) !== req.userId) {
    await NotificationModel.create({
      recipientId: post.authorId,
      actorId: req.userId!,
      type: 'comment',
      entityId: post._id,
      message: `commented: "${text.slice(0, 60)}"`,
    });
  }

  const populated = await CommentModel.findById(created._id)
    .populate('authorId', 'username fullName avatarUrl isVerified')
    .lean<{ authorId?: Record<string, unknown> }>();
  const a = (populated?.authorId ?? {}) as unknown as Record<string, unknown>;

  res.status(201).json({
    comment: {
      id: String(created._id),
      postId,
      text: created.text,
      createdAt: 'Just now',
      likesCount: 0,
      isLiked: false,
      author: {
        id: String(a._id ?? ''),
        username: a.username ?? 'user',
        fullName: a.fullName ?? 'SWAYA User',
        avatarUrl: a.avatarUrl ?? '',
        isVerified: Boolean(a.isVerified),
        isFollowing: false,
      },
    },
  });
});
