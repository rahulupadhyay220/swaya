import { Router } from 'express';
import { z } from 'zod';
import { StoryModel } from '../../models/Story.js';
import { getRedis } from '../../config/redis.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { formatRelativeTime } from '../../utils/formatPost.js';

export const storiesRouter = Router();

const createStorySchema = z.object({
  mediaUrl: z.string().min(1),
  mediaType: z.enum(['image', 'video']).default('image'),
  caption: z.string().max(300).optional(),
});

storiesRouter.get('/feed', optionalAuth, async (req: AuthRequest, res) => {
  const activeStories = await StoryModel.find({ expiresAt: { $gt: new Date() } })
    .sort({ createdAt: 1 })
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline')
    .lean();

  const grouped = new Map<
    string,
    {
      id: string;
      user: Record<string, unknown>;
      hasUnseen: boolean;
      slides: Array<Record<string, unknown>>;
    }
  >();

  for (const st of activeStories) {
    const author = (st.authorId ?? {}) as unknown as Record<string, unknown>;
    const authorId = String(author._id ?? '');
    const viewers = Array.isArray(st.viewers) ? st.viewers.map(String) : [];
    const seenByViewer = req.userId ? viewers.includes(req.userId) : false;

    const entry = grouped.get(authorId) ?? {
      id: `story-group-${authorId}`,
      user: {
        id: authorId,
        username: author.username ?? 'user',
        fullName: author.fullName ?? 'SWAYA User',
        avatarUrl: author.avatarUrl ?? '',
        isVerified: Boolean(author.isVerified),
        isFollowing: false,
        isOnline: Boolean(author.isOnline),
      },
      hasUnseen: false,
      slides: [],
    };

    if (!seenByViewer) entry.hasUnseen = true;
    entry.slides.push({
      id: String(st._id),
      mediaUrl: st.mediaUrl,
      type: st.mediaType ?? 'image',
      durationMs: 4500,
      createdAt: formatRelativeTime(st.createdAt as Date),
    });

    grouped.set(authorId, entry);
  }

  res.json({ stories: Array.from(grouped.values()) });
});

storiesRouter.post('/', requireAuth, async (req: AuthRequest, res) => {
  const parsed = createStorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const story = await StoryModel.create({
    authorId: req.userId!,
    mediaUrl: parsed.data.mediaUrl,
    mediaType: parsed.data.mediaType,
    caption: parsed.data.caption ?? '',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  res.status(201).json({ story });
});

storiesRouter.post('/:id/view', requireAuth, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  const viewerId = req.userId!;
  await StoryModel.updateOne({ _id: storyId }, { $addToSet: { viewers: viewerId } });

  const redis = getRedis();
  if (redis) {
    const key = `story:viewed:${storyId}`;
    await redis.sadd(key, viewerId);
    await redis.expire(key, 60 * 60 * 24);
  }

  res.json({ storyId, viewed: true });
});
