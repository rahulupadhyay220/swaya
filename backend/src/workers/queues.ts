import { Queue, Worker } from 'bullmq';
import { getRedis } from '../config/redis.js';
import { PostModel } from '../models/Post.js';
import { isMongoReady } from '../config/db.js';

let mediaQueue: Queue | null = null;
let mediaWorker: Worker | null = null;

export function initWorkers(): void {
  const connection = getRedis();
  if (!connection) return;

  mediaQueue = new Queue('swaya-media', { connection });

  mediaWorker = new Worker(
    'swaya-media',
    async (job) => {
      if (job.name === 'transcode-media') {
        const { postId, objectKey } = job.data as { postId: string; objectKey: string };
        console.log(`[Worker] Processed media variants for post ${postId}: ${objectKey}`);
      } else if (job.name === 'flush-like-counter') {
        const { postId } = job.data as { postId: string };
        if (!isMongoReady()) return;
        const delta = await connection.getdel(`post:likes:delta:${postId}`);
        if (delta && Number(delta) !== 0) {
          await PostModel.updateOne({ id: postId }, { $inc: { likesCount: Number(delta) } });
        }
      }
    },
    { connection }
  );

  mediaWorker.on('failed', (job, err) => {
    console.warn(`[Worker] Job ${job?.id} failed:`, err.message);
  });
}

export async function enqueueMediaTranscode(postId: string, objectKey: string): Promise<void> {
  if (!mediaQueue) return;
  await mediaQueue.add('transcode-media', { postId, objectKey }, { removeOnComplete: 100 });
}

export async function enqueueLikeFlush(postId: string): Promise<void> {
  if (!mediaQueue) return;
  await mediaQueue.add(
    'flush-like-counter',
    { postId },
    { delay: 5000, jobId: `flush-${postId}`, removeOnComplete: true }
  );
}
