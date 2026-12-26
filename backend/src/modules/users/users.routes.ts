import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { UserModel } from '../../models/User.js';
import { FollowModel } from '../../models/Follow.js';
import { getRedis } from '../../config/redis.js';
import { enqueueNotification } from '../../workers/queues.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';

export const usersRouter = Router();

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(80).optional(),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(
      /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{3,30}(?<!\.)$/,
      'Usernames can only use letters, numbers, underscores, and periods'
    )
    .optional(),
  bio: z.string().max(160, 'Bio must be 160 characters or fewer').optional(),
  avatarUrl: z.string().max(2_000_000).optional(),
  coverUrl: z.string().max(2_000_000).optional(),
});

usersRouter.patch('/me', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName;
  if (parsed.data.bio !== undefined) updates.bio = parsed.data.bio;
  if (parsed.data.avatarUrl !== undefined) updates.avatarUrl = parsed.data.avatarUrl;
  if (parsed.data.coverUrl !== undefined) updates.coverUrl = parsed.data.coverUrl;

  if (parsed.data.username !== undefined) {
    const nextUsername = parsed.data.username.toLowerCase();
    const conflict = await UserModel.exists({ username: nextUsername, _id: { $ne: req.userId } });
    if (conflict) {
      res.status(409).json({ error: 'That username is already taken' });
      return;
    }
    updates.username = nextUsername;
  }

  const updated = await UserModel.findByIdAndUpdate(
    req.userId,
    { $set: updates },
    { new: true }
  ).lean<Record<string, unknown>>();

  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const redis = getRedis();
  if (redis) {
    await redis.del(`user:profile:${req.userId}`, `user:profile:${String(updated.username)}`);
  }

  res.json({
    user: {
      id: String(updated._id),
      username: updated.username,
      email: updated.email,
      fullName: updated.fullName,
      avatarUrl: updated.avatarUrl ?? '',
      coverUrl: updated.coverUrl ?? '',
      bio: updated.bio ?? '',
      isVerified: Boolean(updated.isVerified),
      isOnline: Boolean(updated.isOnline),
      followersCount: updated.followersCount ?? 0,
      followingCount: updated.followingCount ?? 0,
      postsCount: updated.postsCount ?? 0,
    },
  });
});

usersRouter.get('/suggested', optionalAuth, async (req: AuthRequest, res) => {
  const filter = req.userId ? { _id: { $ne: req.userId } } : {};
  const users = await UserModel.find(filter).limit(6).lean();
  const followDocs = req.userId
    ? await FollowModel.find({ followerId: req.userId, status: 'accepted' }).lean()
    : [];
  const followingSet = new Set(followDocs.map((f) => String(f.followingId)));

  res.json({
    users: users.map((u) => ({
      id: String(u._id),
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      isVerified: u.isVerified,
      isFollowing: followingSet.has(String(u._id)),
      isOnline: u.isOnline,
      bio: u.bio,
      followersCount: u.followersCount,
      followingCount: u.followingCount,
      postsCount: u.postsCount,
    })),
  });
});

usersRouter.get('/:usernameOrId', optionalAuth, async (req: AuthRequest, res) => {
  const param = String(req.params.usernameOrId);
  const query = mongoose.isValidObjectId(param) ? { _id: param } : { username: param.toLowerCase() };
  const user = await UserModel.findOne(query).lean<Record<string, unknown>>();
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const targetSettings = (user.settings ?? {}) as {
    privacy?: { isPrivate?: boolean; blockedUserIds?: unknown[] };
  };
  const targetBlocked = (targetSettings.privacy?.blockedUserIds ?? []).map(String);
  if (req.userId && targetBlocked.includes(req.userId)) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (req.userId) {
    const viewer = await UserModel.findById(req.userId)
      .select('settings.privacy.blockedUserIds')
      .lean<{ settings?: { privacy?: { blockedUserIds?: unknown[] } } }>();
    const viewerBlocked = (viewer?.settings?.privacy?.blockedUserIds ?? []).map(String);
    if (viewerBlocked.includes(String(user._id))) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
  }

  const isFollowing = req.userId
    ? Boolean(await FollowModel.exists({ followerId: req.userId, followingId: user._id, status: 'accepted' }))
    : false;

  const payload = {
    id: String(user._id),
    username: user.username,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl,
    coverUrl: user.coverUrl ?? '',
    bio: user.bio,
    isVerified: user.isVerified,
    isPrivate: Boolean(targetSettings.privacy?.isPrivate),
    isFollowing,
    isOnline: user.isOnline,
    followersCount: user.followersCount,
    followingCount: user.followingCount,
    postsCount: user.postsCount,
  };

  res.json({ user: payload });
});

usersRouter.post('/:id/follow', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const targetId = String(req.params.id);
  const followerId = req.userId!;
  if (targetId === followerId) {
    res.status(400).json({ error: 'You cannot follow your own account' });
    return;
  }
  if (!mongoose.isValidObjectId(targetId)) {
    res.status(400).json({ error: 'Invalid target user' });
    return;
  }

  const targetUser = await UserModel.findById(targetId)
    .select('isPrivate settings.privacy')
    .lean<{ isPrivate?: boolean; settings?: { privacy?: { isPrivate?: boolean; blockedUserIds?: unknown[] } } }>();
  if (!targetUser) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const meUser = await UserModel.findById(followerId)
    .select('settings.privacy.blockedUserIds')
    .lean<{ settings?: { privacy?: { blockedUserIds?: unknown[] } } }>();

  const targetBlocked = (targetUser.settings?.privacy?.blockedUserIds ?? []).map(String);
  const myBlocked = (meUser?.settings?.privacy?.blockedUserIds ?? []).map(String);
  if (targetBlocked.includes(followerId) || myBlocked.includes(targetId)) {
    res.status(403).json({ error: 'Action unavailable due to block settings' });
    return;
  }

  const existing = await FollowModel.findOne({ followerId, followingId: targetId });
  if (existing) {
    await existing.deleteOne();
    if (existing.status === 'accepted') {
      await UserModel.updateOne({ _id: targetId, followersCount: { $gt: 0 } }, { $inc: { followersCount: -1 } });
      await UserModel.updateOne({ _id: followerId, followingCount: { $gt: 0 } }, { $inc: { followingCount: -1 } });
    }
    res.json({ userId: targetId, isFollowing: false, status: 'none' });
    return;
  }

  const isTargetPrivate = Boolean(targetUser.settings?.privacy?.isPrivate ?? targetUser.isPrivate);
  const status = isTargetPrivate ? 'pending' : 'accepted';
  await FollowModel.create({ followerId, followingId: targetId, status });
  if (status === 'accepted') {
    await UserModel.updateOne({ _id: targetId }, { $inc: { followersCount: 1 } });
    await UserModel.updateOne({ _id: followerId }, { $inc: { followingCount: 1 } });
  }
  void enqueueNotification({
    recipientId: targetId,
    actorId: followerId,
    type: 'follow',
    entityId: followerId,
    message: status === 'pending' ? 'requested to follow you.' : 'started following you.',
  });

  res.json({ userId: targetId, isFollowing: status === 'accepted', status });
});

usersRouter.get('/:id/followers', async (req, res) => {
  const targetId = String(req.params.id);
  const docs = await FollowModel.find({ followingId: targetId, status: 'accepted' })
    .populate('followerId', 'username fullName avatarUrl isVerified')
    .limit(50)
    .lean();
  res.json({ followers: docs.map((d) => d.followerId) });
});

usersRouter.get('/:id/following', async (req, res) => {
  const targetId = String(req.params.id);
  const docs = await FollowModel.find({ followerId: targetId, status: 'accepted' })
    .populate('followingId', 'username fullName avatarUrl isVerified')
    .limit(50)
    .lean();
  res.json({ following: docs.map((d) => d.followingId) });
});
