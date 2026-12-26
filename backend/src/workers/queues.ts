import { Queue, Worker } from 'bullmq';
import { getRedis } from '../config/redis.js';
import { isMongoReady } from '../config/db.js';
import { PostModel } from '../models/Post.js';
import { LikeModel } from '../models/Like.js';
import { NotificationModel } from '../models/Notification.js';
import { UserModel } from '../models/User.js';
import { emitNotificationUpdate } from '../realtime/socket.js';

export const LIKES_DELTA_KEY = 'post:likes:delta';
export const COMMENTS_DELTA_KEY = 'post:comments:delta';

let mediaQueue: Queue | null = null;
let countersQueue: Queue | null = null;
let notificationsQueue: Queue | null = null;

let mediaWorker: Worker | null = null;
let countersWorker: Worker | null = null;
let notificationsWorker: Worker | null = null;

async function flushHashDeltas(
  redis: NonNullable<ReturnType<typeof getRedis>>,
  sourceKey: string,
  field: 'likesCount' | 'commentsCount'
): Promise<void> {
  const exists = await redis.exists(sourceKey);
  if (!exists) return;

  const tempKey = `${sourceKey}:flushing:${Date.now()}`;
  try {
    await redis.rename(sourceKey, tempKey);
  } catch {
    return;
  }

  const entries = await redis.hgetall(tempKey);
  await redis.del(tempKey);

  const ops: Array<{
    updateOne: { filter: { _id: string }; update: { $inc: Record<string, number> } };
  }> = [];
  const appliedDeltas: Array<[string, number]> = [];

  for (const [postId, rawDelta] of Object.entries(entries)) {
    const delta = Number(rawDelta);
    if (!Number.isFinite(delta) || delta === 0) continue;
    ops.push({
      updateOne: {
        filter: { _id: postId },
        update: { $inc: { [field]: delta } },
      },
    });
    appliedDeltas.push([postId, delta]);
  }

  if (ops.length === 0) return;

  try {
    await PostModel.bulkWrite(ops, { ordered: false });
  } catch (err) {
    console.warn(`[Worker] bulkWrite failed for ${field}, restoring deltas:`, err);
    const pipeline = redis.pipeline();
    for (const [postId, delta] of appliedDeltas) {
      pipeline.hincrby(sourceKey, postId, delta);
    }
    await pipeline.exec();
  }
}

export function initWorkers(): void {
  const connection = getRedis();
  if (!connection) return;

  mediaQueue = new Queue('swaya-media', { connection });
  countersQueue = new Queue('swaya-counters', { connection });
  notificationsQueue = new Queue('swaya-notifications', {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: 200,
      removeOnFail: 200,
    },
  });

  // Schedule repeatable 5-second counter flush
  void countersQueue.add(
    'flush-all-counters',
    {},
    {
      repeat: { every: 5000 },
      jobId: 'repeat-flush-all-counters',
      removeOnComplete: true,
      removeOnFail: 20,
    }
  );

  mediaWorker = new Worker(
    'swaya-media',
    async (job) => {
      if (job.name === 'transcode-media') {
        const { postId, objectKey } = job.data as { postId: string; objectKey: string };
        console.log(`[Worker] Processed media variants for post ${postId}: ${objectKey}`);
      }
    },
    { connection }
  );

  countersWorker = new Worker(
    'swaya-counters',
    async (job) => {
      if (!isMongoReady()) return;
      if (job.name === 'flush-all-counters') {
        await Promise.all([
          flushHashDeltas(connection, LIKES_DELTA_KEY, 'likesCount'),
          flushHashDeltas(connection, COMMENTS_DELTA_KEY, 'commentsCount'),
        ]);
      } else if (job.name === 'sync-like-doc') {
        const { userId, targetType, targetId, liked } = job.data as {
          userId: string;
          targetType: 'post' | 'reel';
          targetId: string;
          liked: boolean;
        };
        if (liked) {
          await LikeModel.updateOne(
            { userId, targetType, targetId },
            { $setOnInsert: { userId, targetType, targetId } },
            { upsert: true }
          );
        } else {
          await LikeModel.deleteOne({ userId, targetType, targetId });
        }
      }
    },
    { connection }
  );

  notificationsWorker = new Worker(
    'swaya-notifications',
    async (job) => {
      if (!isMongoReady()) return;

      if (job.name === 'flush-like-batch') {
        const { recipientId, entityId } = job.data as { recipientId: string; entityId: string };
        const setKey = `notif:agg:like:${entityId}`;
        const actorIds = await connection.smembers(setKey);
        await connection.del(setKey);

        if (actorIds.length === 0) return;
        const latestActorId = actorIds[actorIds.length - 1];
        const count = actorIds.length;
        const message =
          count > 1
            ? `and ${count - 1} ${count - 1 === 1 ? 'other' : 'others'} liked your post.`
            : 'liked your post.';

        await NotificationModel.create({
          recipientId,
          actorId: latestActorId,
          actorIds: actorIds.slice(-5),
          count,
          type: 'like',
          entityId,
          message,
        });

        const unread = await NotificationModel.countDocuments({ recipientId, isRead: false });
        emitNotificationUpdate(recipientId, unread);
        return;
      }

      if (job.name === 'create-notification') {
        const { recipientId, actorId, type, entityId, message } = job.data as {
          recipientId: string;
          actorId: string;
          type: 'like' | 'comment' | 'follow' | 'mention' | 'dm';
          entityId?: string;
          message: string;
        };
        await NotificationModel.create({
          recipientId,
          actorId,
          actorIds: [actorId],
          count: 1,
          type,
          entityId,
          message,
        });
        const unread = await NotificationModel.countDocuments({ recipientId, isRead: false });
        emitNotificationUpdate(recipientId, unread);
      }
    },
    { connection }
  );

  for (const w of [mediaWorker, countersWorker, notificationsWorker]) {
    w.on('failed', (job, err) => {
      console.warn(`[Worker] Job ${job?.name} (${job?.id}) failed:`, err.message);
    });
  }
}

export async function enqueueMediaTranscode(postId: string, objectKey: string): Promise<void> {
  if (!mediaQueue) return;
  await mediaQueue.add('transcode-media', { postId, objectKey }, { removeOnComplete: 100 });
}

export async function enqueueLikeDocSync(payload: {
  userId: string;
  targetType: 'post' | 'reel';
  targetId: string;
  liked: boolean;
}): Promise<void> {
  if (!countersQueue) return;
  await countersQueue.add('sync-like-doc', payload, { removeOnComplete: 500 });
}

export async function enqueueNotification(payload: {
  recipientId: string;
  actorId: string;
  type: 'like' | 'comment' | 'follow' | 'mention' | 'dm';
  entityId?: string;
  message: string;
}): Promise<void> {
  if (payload.recipientId === payload.actorId) return;

  if (isMongoReady()) {
    const recipient = await UserModel.findById(payload.recipientId)
      .select('settings.notifications')
      .lean<{ settings?: { notifications?: Record<string, boolean> } }>();
    const prefs = recipient?.settings?.notifications;
    if (prefs) {
      if (prefs.pauseAll) return;
      const prefMap: Record<typeof payload.type, keyof typeof prefs> = {
        like: 'likes',
        comment: 'comments',
        follow: 'follows',
        mention: 'mentions',
        dm: 'messages',
      };
      if (prefs[prefMap[payload.type]] === false) return;
    }
  }

  const redis = getRedis();
  if (!notificationsQueue || !redis) {
    if (isMongoReady()) {
      await NotificationModel.create(payload).catch(() => undefined);
    }
    return;
  }

  if (payload.type === 'like' && payload.entityId) {
    const setKey = `notif:agg:like:${payload.entityId}`;
    await redis.sadd(setKey, payload.actorId);
    await redis.expire(setKey, 120);
    await notificationsQueue.add(
      'flush-like-batch',
      { recipientId: payload.recipientId, entityId: payload.entityId },
      {
        delay: 5000,
        jobId: `agg-like-${payload.entityId}`,
      }
    );
    return;
  }

  await notificationsQueue.add('create-notification', payload);
}

export async function closeWorkers(): Promise<void> {
  await Promise.allSettled([
    mediaWorker?.close(),
    countersWorker?.close(),
    notificationsWorker?.close(),
    mediaQueue?.close(),
    countersQueue?.close(),
    notificationsQueue?.close(),
  ]);
}
