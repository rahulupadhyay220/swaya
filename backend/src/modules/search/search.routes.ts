import { Router } from 'express';
import { UserModel } from '../../models/User.js';
import { PostModel } from '../../models/Post.js';
import { SearchHistoryModel } from '../../models/SearchHistory.js';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.js';
import { hydratePosts } from '../../utils/formatPost.js';

export const searchRouter = Router();

searchRouter.get('/search', optionalAuth, async (req: AuthRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const typeFilter = req.query.type === 'reel' || req.query.type === 'post' ? req.query.type : undefined;

  if (!q) {
    const recent = req.userId
      ? await SearchHistoryModel.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(6).lean()
      : [];
    const postFilter: Record<string, unknown> = { isArchived: false };
    if (typeFilter) postFilter.type = typeFilter;
    const rawPosts = await PostModel.find(postFilter)
      .sort({ likesCount: -1, createdAt: -1 })
      .limit(20)
      .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
      .lean();
    const posts = await hydratePosts(rawPosts as unknown as Array<Record<string, unknown>>, req.userId);
    res.json({ users: [], posts, recent: recent.map((r) => r.query) });
    return;
  }

  if (req.userId && q.length >= 2) {
    await SearchHistoryModel.create({ userId: req.userId, query: q }).catch(() => undefined);
  }

  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const [users, rawPosts] = await Promise.all([
    UserModel.find({ $or: [{ username: regex }, { fullName: regex }] })
      .limit(10)
      .lean(),
    PostModel.find({
      isArchived: false,
      ...(typeFilter ? { type: typeFilter } : {}),
      $or: [{ caption: regex }, { hashtags: regex }, { location: regex }],
    })
      .sort({ createdAt: -1 })
      .limit(24)
      .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
      .lean(),
  ]);

  const posts = await hydratePosts(rawPosts as unknown as Array<Record<string, unknown>>, req.userId);
  res.json({
    users: users.map((u) => ({
      id: String(u._id),
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      isVerified: u.isVerified,
      isFollowing: false,
    })),
    posts,
  });
});

searchRouter.get('/explore', optionalAuth, async (req: AuthRequest, res) => {
  const rawPosts = await PostModel.find({ isArchived: false })
    .sort({ likesCount: -1, createdAt: -1 })
    .limit(24)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();
  const posts = await hydratePosts(rawPosts as unknown as Array<Record<string, unknown>>, req.userId);
  res.json({ posts });
});
