import { Router } from 'express';
import { UserModel } from '../../models/User.js';
import { PostModel } from '../../models/Post.js';
import { FollowModel } from '../../models/Follow.js';
import { SearchHistoryModel } from '../../models/SearchHistory.js';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.js';
import { hydratePosts } from '../../utils/formatPost.js';

export const searchRouter = Router();

async function getExcludedAuthorIds(viewerId?: string): Promise<{
  blockedIds: string[];
  hiddenPrivateAuthorIds: string[];
}> {
  const [privateUsers, blockedByOthers, viewerDoc, acceptedFollows] = await Promise.all([
    UserModel.find({ 'settings.privacy.isPrivate': true }).select('_id').lean(),
    viewerId
      ? UserModel.find({ 'settings.privacy.blockedUserIds': viewerId }).select('_id').lean()
      : Promise.resolve([]),
    viewerId
      ? UserModel.findById(viewerId)
          .select('settings.privacy.blockedUserIds')
          .lean<{ settings?: { privacy?: { blockedUserIds?: unknown[] } } }>()
      : Promise.resolve(null),
    viewerId
      ? FollowModel.find({ followerId: viewerId, status: 'accepted' }).select('followingId').lean()
      : Promise.resolve([]),
  ]);

  const blockedSet = new Set<string>(blockedByOthers.map((u) => String(u._id)));
  for (const id of viewerDoc?.settings?.privacy?.blockedUserIds ?? []) {
    blockedSet.add(String(id));
  }

  const allowedPrivateSet = new Set<string>(acceptedFollows.map((f) => String(f.followingId)));
  if (viewerId) allowedPrivateSet.add(viewerId);

  const hiddenPrivateAuthorIds = privateUsers
    .map((u) => String(u._id))
    .filter((id) => !allowedPrivateSet.has(id));

  return {
    blockedIds: Array.from(blockedSet),
    hiddenPrivateAuthorIds,
  };
}

searchRouter.get('/search', optionalAuth, async (req: AuthRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const typeFilter = req.query.type === 'reel' || req.query.type === 'post' ? req.query.type : undefined;
  const { blockedIds, hiddenPrivateAuthorIds } = await getExcludedAuthorIds(req.userId);
  const excludedPostAuthors = Array.from(new Set([...blockedIds, ...hiddenPrivateAuthorIds]));

  if (!q) {
    const recent = req.userId
      ? await SearchHistoryModel.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(6).lean()
      : [];
    const postFilter: Record<string, unknown> = {
      isArchived: false,
      ...(excludedPostAuthors.length > 0 ? { authorId: { $nin: excludedPostAuthors } } : {}),
    };
    if (typeFilter) postFilter.type = typeFilter;
    const rawPosts = await PostModel.find(postFilter)
      .read('secondaryPreferred')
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
    UserModel.find({
      ...(blockedIds.length > 0 ? { _id: { $nin: blockedIds } } : {}),
      $or: [{ username: regex }, { fullName: regex }],
    })
      .read('secondaryPreferred')
      .limit(10)
      .lean(),
    PostModel.find({
      isArchived: false,
      ...(excludedPostAuthors.length > 0 ? { authorId: { $nin: excludedPostAuthors } } : {}),
      ...(typeFilter ? { type: typeFilter } : {}),
      $or: [{ caption: regex }, { hashtags: regex }, { location: regex }],
    })
      .read('secondaryPreferred')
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
  const { blockedIds, hiddenPrivateAuthorIds } = await getExcludedAuthorIds(req.userId);
  const excludedPostAuthors = Array.from(new Set([...blockedIds, ...hiddenPrivateAuthorIds]));
  const rawPosts = await PostModel.find({
    isArchived: false,
    ...(excludedPostAuthors.length > 0 ? { authorId: { $nin: excludedPostAuthors } } : {}),
  })
    .read('secondaryPreferred')
    .sort({ likesCount: -1, createdAt: -1 })
    .limit(24)
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline bio followersCount followingCount postsCount')
    .lean();
  const posts = await hydratePosts(rawPosts as unknown as Array<Record<string, unknown>>, req.userId);
  res.json({ posts });
});
