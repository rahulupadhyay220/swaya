import { getRedis } from '../config/redis.js';
import { PostModel } from '../models/Post.js';
import { LikeModel } from '../models/Like.js';
import {
  COMMENTS_DELTA_KEY,
  LIKES_DELTA_KEY,
  enqueueLikeDocSync,
} from '../workers/queues.js';

export async function togglePostLikeFast(params: {
  postId: string;
  userId: string;
  postType: 'post' | 'reel';
  dbLikesCount: number;
}): Promise<{ isLiked: boolean; likesCount: number }> {
  const { postId, userId, postType, dbLikesCount } = params;
  const redis = getRedis();

  if (!redis) {
    const existing = await LikeModel.findOne({ userId, targetType: postType, targetId: postId });
    if (existing) {
      await existing.deleteOne();
      const updated = await PostModel.findByIdAndUpdate(
        postId,
        { $inc: { likesCount: -1 } },
        { new: true }
      ).lean<{ likesCount?: number }>();
      return { isLiked: false, likesCount: Math.max(0, updated?.likesCount ?? dbLikesCount - 1) };
    }
    await LikeModel.create({ userId, targetType: postType, targetId: postId });
    const updated = await PostModel.findByIdAndUpdate(
      postId,
      { $inc: { likesCount: 1 } },
      { new: true }
    ).lean<{ likesCount?: number }>();
    return { isLiked: true, likesCount: updated?.likesCount ?? dbLikesCount + 1 };
  }

  const likedSetKey = `post:liked:${postId}`;
  const hasSet = await redis.exists(likedSetKey);
  if (!hasSet) {
    const existingLikes = await LikeModel.find({ targetType: postType, targetId: postId })
      .select('userId')
      .lean();
    if (existingLikes.length > 0) {
      await redis.sadd(likedSetKey, ...existingLikes.map((l) => String(l.userId)));
    } else {
      await redis.sadd(likedSetKey, '__init__');
    }
    await redis.expire(likedSetKey, 3600);
  }

  const alreadyLiked = (await redis.sismember(likedSetKey, userId)) === 1;
  let isLiked: boolean;
  let newDelta: number;

  if (alreadyLiked) {
    await redis.srem(likedSetKey, userId);
    newDelta = await redis.hincrby(LIKES_DELTA_KEY, postId, -1);
    isLiked = false;
  } else {
    await redis.sadd(likedSetKey, userId);
    newDelta = await redis.hincrby(LIKES_DELTA_KEY, postId, 1);
    isLiked = true;
  }

  await enqueueLikeDocSync({ userId, targetType: postType, targetId: postId, liked: isLiked });
  return {
    isLiked,
    likesCount: Math.max(0, dbLikesCount + newDelta),
  };
}

export async function incrementCommentCountFast(postId: string): Promise<void> {
  const redis = getRedis();
  if (!redis) {
    await PostModel.updateOne({ _id: postId }, { $inc: { commentsCount: 1 } });
    return;
  }
  await redis.hincrby(COMMENTS_DELTA_KEY, postId, 1);
}

export async function overlayCounterDeltas<
  T extends { id: string; likesCount?: unknown; commentsCount?: unknown },
>(posts: T[]): Promise<T[]> {
  if (posts.length === 0) return posts;
  const redis = getRedis();
  if (!redis) return posts;

  const ids = posts.map((p) => p.id);
  const [likeDeltas, commentDeltas] = await Promise.all([
    redis.hmget(LIKES_DELTA_KEY, ...ids),
    redis.hmget(COMMENTS_DELTA_KEY, ...ids),
  ]);

  return posts.map((p, idx) => {
    const likeDelta = Number(likeDeltas[idx] ?? 0);
    const commentDelta = Number(commentDeltas[idx] ?? 0);
    const baseLikes = Number(p.likesCount ?? 0);
    const baseComments = Number(p.commentsCount ?? 0);
    return {
      ...p,
      likesCount: Math.max(0, baseLikes + (Number.isFinite(likeDelta) ? likeDelta : 0)),
      commentsCount: Math.max(0, baseComments + (Number.isFinite(commentDelta) ? commentDelta : 0)),
    };
  });
}
