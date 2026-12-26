import { Router } from 'express';
import { NotificationModel } from '../../models/Notification.js';
import { FollowModel } from '../../models/Follow.js';
import { PostModel } from '../../models/Post.js';
import { emitNotificationUpdate } from '../../realtime/socket.js';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { formatRelativeTime } from '../../utils/formatPost.js';

export const notificationsRouter = Router();

function getTimeBucket(date: Date): 'today' | 'this_week' | 'earlier' {
  const ageMs = Date.now() - date.getTime();
  if (ageMs <= 24 * 60 * 60 * 1000) return 'today';
  if (ageMs <= 7 * 24 * 60 * 60 * 1000) return 'this_week';
  return 'earlier';
}

notificationsRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  const recipientId = req.userId!;
  const [docs, unreadCount, myFollows] = await Promise.all([
    NotificationModel.find({ recipientId })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('actorId', 'username fullName avatarUrl isVerified isOnline')
      .lean(),
    NotificationModel.countDocuments({ recipientId, isRead: false }),
    FollowModel.find({ followerId: recipientId, status: 'accepted' })
      .select('followingId')
      .lean(),
  ]);

  const followingSet = new Set(myFollows.map((f) => String(f.followingId)));

  const postEntityIds = docs
    .filter((n) => (n.type === 'like' || n.type === 'comment' || n.type === 'mention') && n.entityId)
    .map((n) => n.entityId);

  const postDocs =
    postEntityIds.length > 0
      ? await PostModel.find({ _id: { $in: postEntityIds } })
          .select('media thumbnailUrl')
          .lean()
      : [];

  const postThumbMap = new Map<string, string>();
  for (const p of postDocs) {
    const mediaArr = Array.isArray(p.media) ? p.media : [];
    const first = mediaArr[0] as { thumbnailUrl?: string; url?: string } | undefined;
    const thumb = p.thumbnailUrl ?? first?.thumbnailUrl ?? first?.url ?? '';
    if (thumb) postThumbMap.set(String(p._id), thumb);
  }

  res.json({
    unreadCount,
    notifications: docs.map((n) => {
      const actor = (n.actorId ?? {}) as unknown as Record<string, unknown>;
      const actorIdStr = String(actor._id ?? '');
      const entityIdStr = n.entityId ? String(n.entityId) : undefined;
      return {
        id: String(n._id),
        type: n.type,
        postId: entityIdStr,
        postThumbnail: entityIdStr ? postThumbMap.get(entityIdStr) : undefined,
        message: n.message,
        count: (n as { count?: number }).count ?? 1,
        bucket: getTimeBucket(new Date(n.createdAt as Date)),
        createdAt: formatRelativeTime(n.createdAt as Date),
        read: Boolean(n.isRead),
        actor: {
          id: actorIdStr,
          username: actor.username ?? 'user',
          fullName: actor.fullName ?? 'SWAYA User',
          avatarUrl: actor.avatarUrl ?? '',
          isVerified: Boolean(actor.isVerified),
          isFollowing: followingSet.has(actorIdStr),
          isOnline: Boolean(actor.isOnline),
        },
      };
    }),
  });
});

notificationsRouter.post('/read', requireAuth, async (req: AuthRequest, res) => {
  const recipientId = req.userId!;
  const ids = Array.isArray(req.body?.ids) ? (req.body.ids as string[]) : null;
  const filter = ids?.length
    ? { recipientId, _id: { $in: ids } }
    : { recipientId, isRead: false };
  await NotificationModel.updateMany(filter, { $set: { isRead: true } });
  const unreadCount = await NotificationModel.countDocuments({ recipientId, isRead: false });
  emitNotificationUpdate(recipientId, unreadCount);
  res.json({ ok: true, unreadCount });
});
