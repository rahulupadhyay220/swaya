import { Redis } from 'ioredis';
import { env } from './env.js';

let redisClient: Redis | null = null;

export function getRedis(): Redis | null {
  if (!env.redisUrl) return null;
  if (!redisClient) {
    redisClient = new Redis(env.redisUrl, {
      maxRetriesPerRequest: null, // Required for BullMQ
      lazyConnect: true,
    });
    redisClient.on('error', (err) => {
      console.warn('[Redis] Connection warning:', err.message);
    });
  }
  return redisClient;
}

export async function connectRedis(): Promise<Redis | null> {
  const client = getRedis();
  if (!client) {
    console.log('[Redis] REDIS_URL not set — caching & queues running in-process.');
    return null;
  }
  try {
    await client.connect();
    console.log('[Redis] Connected.');
    return client;
  } catch (err) {
    console.warn('[Redis] Unavailable, falling back to in-process mode:', err);
    redisClient = null;
    return null;
  }
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit().catch(() => redisClient?.disconnect());
    redisClient = null;
  }
}
