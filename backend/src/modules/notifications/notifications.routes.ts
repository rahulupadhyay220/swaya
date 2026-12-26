import { Router } from 'express';
import { NotificationModel } from '../../models/Notification.js';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { formatRelativeTime } from '../../utils/formatPost.js';

export const notificationsRouter = Router();

notificationsRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  const recipientId = req.userId!;
  const docs = await NotificationModel.find({ recipientId })
    .sort({ createdAt: -1 })
    .limit(40)
    .populate('actorId', 'username fullName avatarUrl isVerified isOnline')
    .lean();

  res.json({
    notifications: docs.map((n) => {
      const actor = (n.actorId ?? {}) as unknown as Record<string, unknown>;
      return {
        id: String(n._id),
        type: n.type,
        postId: n.entityId ? String(n.entityId) : undefined,
        message: n.message,
        createdAt: formatRelativeTime(n.createdAt as Date),
        read: Boolean(n.isRead),
        actor: {
          id: String(actor._id ?? ''),
          username: actor.username ?? 'user',
          fullName: actor.fullName ?? 'SWAYA User',
          avatarUrl: actor.avatarUrl ?? '',
          isVerified: Boolean(actor.isVerified),
          isFollowing: false,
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
  res.json({ ok: true });
});
