import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { PostModel } from '../../models/Post.js';
import { LikeModel } from '../../models/Like.js';
import { CommentModel } from '../../models/Comment.js';
import { FollowModel } from '../../models/Follow.js';
import { UserModel } from '../../models/User.js';
import { getRedis } from '../../config/redis.js';
import { emitPostViewUpdate } from '../../realtime/socket.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { enqueueMediaTranscode, enqueueNotification } from '../../workers/queues.js';
import {
  incrementCommentCountFast,
  overlayCounterDeltas,
  togglePostLikeFast,
} from '../../services/counters.js';
import { formatRelativeTime, hydratePosts } from '../../utils/formatPost.js';

async function invalidateFeedCaches(): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    const stream = redis.scanStream({ match: 'feed:*', count: 100 });
    for await (const keys of stream as AsyncIterable<string[]>) {
      if (keys.length > 0) await redis.del(...keys);
    }
  } catch {
    // non-fatal cache invalidation
  }
}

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

postsRouter.get('/saved', requireAuth, async (req: AuthRequest, res) => {
  const [raw, userDoc] = await Promise.all([
    PostModel.find({ isArchived: false, savedBy: req.userId! })
      .sort({ _id: -1 })
      .limit(50)
      .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
      .lean(),
    UserModel.findById(req.userId!)
      .select('savedCollections')
      .lean<{ savedCollections?: Array<{ _id: unknown; name: string; postIds: unknown[] }> }>(),
  ]);
  const hydrated = await hydratePosts(raw as unknown as Array<Record<string, unknown>>, req.userId);
  const posts = await overlayCounterDeltas(hydrated);
  const collections = (userDoc?.savedCollections ?? []).map((c) => ({
    id: String(c._id),
    name: c.name,
    postIds: (c.postIds ?? []).map(String),
  }));
  res.json({ posts, collections });
});

postsRouter.post('/saved/collections', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const postIds = Array.isArray(req.body?.postIds) ? (req.body.postIds as string[]) : [];
  if (!name || name.length > 60) {
    res.status(400).json({ error: 'Collection name (1-60 chars) is required' });
    return;
  }

  const updated = await UserModel.findByIdAndUpdate(
    req.userId!,
    { $push: { savedCollections: { name, postIds } } },
    { new: true }
  )
    .select('savedCollections')
    .lean<{ savedCollections?: Array<{ _id: unknown; name: string; postIds: unknown[] }> }>();

  const collections = (updated?.savedCollections ?? []).map((c) => ({
    id: String(c._id),
    name: c.name,
    postIds: (c.postIds ?? []).map(String),
  }));
  res.status(201).json({ collections });
});

postsRouter.get('/tagged', requireAuth, async (req: AuthRequest, res) => {
  const me = await UserModel.findById(req.userId!).select('username').lean<{ username?: string }>();
  if (!me?.username) {
    res.json({ posts: [] });
    return;
  }
  const raw = await PostModel.find({ isArchived: false, mentions: me.username.toLowerCase() })
    .sort({ _id: -1 })
    .limit(50)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();
  const hydrated = await hydratePosts(raw as unknown as Array<Record<string, unknown>>, req.userId);
  const posts = await overlayCounterDeltas(hydrated);
  res.json({ posts });
});

// Cursor-based Home Feed (/api/feed or /api/posts)
postsRouter.get('/', optionalAuth, async (req: AuthRequest, res) => {
  const limit = Math.min(Number(req.query.limit ?? 15), 50);
  const cursor = typeof req.query.cursor === 'string' && mongoose.isValidObjectId(req.query.cursor)
    ? req.query.cursor
    : undefined;
  const tab = req.query.tab === 'following' ? 'following' : 'latest';
  const typeFilter = req.query.type === 'reel' ? 'reel' : undefined;
  const redis = getRedis();
  const cacheKey = !cursor ? `feed:${typeFilter ?? 'home'}:${tab}:${req.userId ?? 'anon'}:p1` : null;

  if (redis && cacheKey) {
    const cached = await redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached) as { posts: Array<{ id: string; likesCount: number; commentsCount: number }>; nextCursor: string | null };
      const freshPosts = await overlayCounterDeltas(parsed.posts);
      res.json({ posts: freshPosts, nextCursor: parsed.nextCursor });
      return;
    }
  }

  const filter: Record<string, unknown> = { isArchived: false };
  if (typeFilter) filter.type = typeFilter;
  if (cursor) filter._id = { $lt: new mongoose.Types.ObjectId(cursor) };

  if (tab === 'following' && req.userId) {
    const follows = await FollowModel.find({ followerId: req.userId, status: 'accepted' })
      .read('secondaryPreferred')
      .lean();
    filter.authorId = { $in: follows.map((f) => f.followingId) };
  } else {
    // Enforce private account visibility: hide posts from private accounts unless viewer is owner or approved follower
    const [privateUsers, acceptedFollows] = await Promise.all([
      UserModel.find({ isPrivate: true }).select('_id').read('secondaryPreferred').lean(),
      req.userId
        ? FollowModel.find({ followerId: req.userId, status: 'accepted' }).select('followingId').lean()
        : Promise.resolve([]),
    ]);
    const allowedSet = new Set(acceptedFollows.map((f) => String(f.followingId)));
    if (req.userId) allowedSet.add(req.userId);
    const blockedPrivateIds = privateUsers
      .map((u) => u._id)
      .filter((id) => !allowedSet.has(String(id)));
    if (blockedPrivateIds.length > 0) {
      filter.authorId = { $nin: blockedPrivateIds };
    }
  }

  const raw = await PostModel.find(filter)
    .read('secondaryPreferred')
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();

  const hasMore = raw.length > limit;
  const slice = hasMore ? raw.slice(0, limit) : raw;
  const hydrated = await hydratePosts(slice as unknown as Array<Record<string, unknown>>, req.userId);
  const posts = await overlayCounterDeltas(hydrated);
  const nextCursor = hasMore ? String(slice[slice.length - 1]._id) : null;

  if (redis && cacheKey) {
    await redis.set(cacheKey, JSON.stringify({ posts, nextCursor }), 'EX', 45);
  }

  res.json({ posts, nextCursor });
});

postsRouter.post('/', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const hashtags = Array.from(parsed.data.caption.matchAll(/#([a-zA-Z0-9_]+)/g)).map((m) => m[1].toLowerCase());
  let mentions = Array.from(parsed.data.caption.matchAll(/@([a-zA-Z0-9._]+)/g)).map((m) => m[1].toLowerCase());
  const authorDoc = await UserModel.findById(req.userId!).select('isPrivate').lean<{ isPrivate?: boolean }>();
  if (authorDoc?.isPrivate && mentions.length > 0) {
    // Private accounts can only tag people who follow them
    const followers = await FollowModel.find({ followingId: req.userId!, status: 'accepted' })
      .populate('followerId', 'username')
      .lean();
    const followerUsernames = new Set(
      followers.map((f) => String((f.followerId as { username?: string })?.username ?? '').toLowerCase())
    );
    mentions = mentions.filter((m) => followerUsernames.has(m));
  }
  const isVideo = parsed.data.type === 'reel' || parsed.data.mediaUrl.endsWith('.m3u8');

  const created = await PostModel.create({
    authorId: req.userId!,
    type: parsed.data.type,
    allowReuse: !authorDoc?.isPrivate,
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
  await invalidateFeedCaches();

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

  const post = await PostModel.findById(postId).select('authorId type likesCount').lean<{
    _id: mongoose.Types.ObjectId;
    authorId: mongoose.Types.ObjectId;
    type?: 'post' | 'reel';
    likesCount?: number;
  }>();
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const targetType = post.type === 'reel' ? 'reel' : 'post';
  const result = await togglePostLikeFast({
    postId,
    userId,
    postType: targetType,
    dbLikesCount: post.likesCount ?? 0,
  });

  if (result.isLiked && String(post.authorId) !== userId) {
    void enqueueNotification({
      recipientId: String(post.authorId),
      actorId: userId,
      type: 'like',
      entityId: postId,
      message: `liked your ${targetType}.`,
    });
  }

  res.json({ postId, isLiked: result.isLiked, likesCount: result.likesCount });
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
    await invalidateFeedCaches();
    res.json({ postId, isSaved: false });
    return;
  }
  await PostModel.updateOne({ _id: post._id }, { $addToSet: { savedBy: userId } });
  await invalidateFeedCaches();
  res.json({ postId, isSaved: true });
});

postsRouter.get('/:id/likes', async (req, res) => {
  const postId = String(req.params.id);
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ error: 'Invalid post ID' });
    return;
  }

  const dbLikes = await LikeModel.find({ targetId: postId, targetType: { $in: ['post', 'reel'] } })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('userId', 'username fullName avatarUrl isVerified')
    .lean();

  const usersMap = new Map<string, Record<string, unknown>>();
  for (const l of dbLikes) {
    const u = (l.userId ?? {}) as unknown as Record<string, unknown>;
    const uid = String(u._id ?? '');
    if (!uid) continue;
    usersMap.set(uid, {
      id: uid,
      username: u.username ?? 'user',
      fullName: u.fullName ?? 'SWAYA User',
      avatarUrl: u.avatarUrl ?? '',
      isVerified: Boolean(u.isVerified),
    });
  }

  const redis = getRedis();
  if (redis) {
    const bufferedIds = await redis.smembers(`post:liked:${postId}`);
    const missingIds = bufferedIds.filter(
      (id) => id !== '__init__' && !usersMap.has(id) && mongoose.isValidObjectId(id)
    );
    if (missingIds.length > 0) {
      const extraUsers = await UserModel.find({ _id: { $in: missingIds } })
        .select('username fullName avatarUrl isVerified')
        .lean();
      for (const u of extraUsers) {
        const uid = String(u._id);
        usersMap.set(uid, {
          id: uid,
          username: u.username,
          fullName: u.fullName,
          avatarUrl: u.avatarUrl,
          isVerified: Boolean(u.isVerified),
        });
      }
    }
  }

  res.json({ likes: Array.from(usersMap.values()) });
});

postsRouter.post('/:id/view', optionalAuth, async (req, res) => {
  const postId = String(req.params.id);
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ error: 'Invalid post ID' });
    return;
  }

  const updated = await PostModel.findByIdAndUpdate(
    postId,
    { $inc: { viewsCount: 1 } },
    { new: true }
  )
    .select('viewsCount')
    .lean<{ viewsCount?: number }>();

  if (!updated) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }

  const viewsCount = updated.viewsCount ?? 1;
  emitPostViewUpdate(postId, viewsCount);
  res.json({ postId, viewsCount });
});

const editPostSchema = z.object({
  caption: z.string().max(2200).optional(),
  location: z.string().max(120).optional(),
  hideLikeCount: z.boolean().optional(),
  commentsDisabled: z.boolean().optional(),
  allowReuse: z.boolean().optional(),
});

postsRouter.patch('/:id', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const postId = String(req.params.id);
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ error: 'Invalid post ID' });
    return;
  }
  const parsed = editPostSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const post = await PostModel.findById(postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }
  if (String(post.authorId) !== req.userId) {
    res.status(403).json({ error: 'You can only edit your own post' });
    return;
  }

  if (parsed.data.caption !== undefined) {
    post.caption = parsed.data.caption;
    post.hashtags = Array.from(parsed.data.caption.matchAll(/#([a-zA-Z0-9_]+)/g)).map((m) =>
      m[1].toLowerCase()
    );
    post.mentions = Array.from(parsed.data.caption.matchAll(/@([a-zA-Z0-9._]+)/g)).map((m) =>
      m[1].toLowerCase()
    );
  }
  if (parsed.data.location !== undefined) post.location = parsed.data.location || undefined;
  if (parsed.data.hideLikeCount !== undefined) post.hideLikeCount = parsed.data.hideLikeCount;
  if (parsed.data.commentsDisabled !== undefined) {
    post.commentsDisabled = parsed.data.commentsDisabled;
  }
  if (parsed.data.allowReuse !== undefined) {
    (post as { allowReuse?: boolean }).allowReuse = parsed.data.allowReuse;
  }

  await post.save();
  await invalidateFeedCaches();

  const populated = await PostModel.findById(post._id)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();
  const [hydrated] = await hydratePosts(
    [populated as unknown as Record<string, unknown>],
    req.userId
  );
  res.json({ post: hydrated });
});

postsRouter.delete('/:id', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const postId = String(req.params.id);
  if (!mongoose.isValidObjectId(postId)) {
    res.status(400).json({ error: 'Invalid post ID' });
    return;
  }

  const post = await PostModel.findById(postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found' });
    return;
  }
  if (String(post.authorId) !== req.userId) {
    res.status(403).json({ error: 'You can only delete your own post' });
    return;
  }

  await Promise.all([
    post.deleteOne(),
    CommentModel.deleteMany({ postId: post._id }),
    LikeModel.deleteMany({ targetId: post._id }),
    UserModel.updateOne({ _id: req.userId, postsCount: { $gt: 0 } }, { $inc: { postsCount: -1 } }),
  ]);
  await invalidateFeedCaches();

  res.json({ postId, deleted: true });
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
  if ((post as { commentsDisabled?: boolean }).commentsDisabled) {
    res.status(403).json({ error: 'Commenting is turned off for this post' });
    return;
  }

  if (String(post.authorId) !== req.userId) {
    const author = await UserModel.findById(post.authorId)
      .select('settings.privacy.blockedUserIds settings.interactions')
      .lean<{
        settings?: {
          privacy?: { blockedUserIds?: unknown[] };
          interactions?: {
            blockedCommentUserIds?: unknown[];
            customHiddenWords?: string[];
          };
        };
      }>();
    const blocked = (author?.settings?.privacy?.blockedUserIds ?? []).map(String);
    const blockedCommenters = (author?.settings?.interactions?.blockedCommentUserIds ?? []).map(String);
    if (blocked.includes(req.userId!) || blockedCommenters.includes(req.userId!)) {
      res.status(403).json({ error: 'You cannot comment on this post' });
      return;
    }
    const hiddenWords = author?.settings?.interactions?.customHiddenWords ?? [];
    const lowerText = text.toLowerCase();
    if (hiddenWords.some((w) => w && lowerText.includes(w.toLowerCase()))) {
      res.status(403).json({ error: 'Your comment contains words filtered by the author' });
      return;
    }
  }

  const created = await CommentModel.create({
    postId: post._id,
    authorId: req.userId!,
    text,
    parentCommentId,
  });

  await incrementCommentCountFast(postId);

  if (String(post.authorId) !== req.userId) {
    void enqueueNotification({
      recipientId: String(post.authorId),
      actorId: req.userId!,
      type: 'comment',
      entityId: postId,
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
