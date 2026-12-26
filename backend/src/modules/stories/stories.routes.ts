import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { StoryModel } from '../../models/Story.js';
import { UserModel } from '../../models/User.js';
import { FollowModel } from '../../models/Follow.js';
import { getRedis } from '../../config/redis.js';
import { emitStoryViewUpdate } from '../../realtime/socket.js';
import { optionalAuth, requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { formatRelativeTime } from '../../utils/formatPost.js';

export const storiesRouter = Router();

const createStorySchema = z.object({
  mediaUrl: z.string().min(1),
  mediaType: z.enum(['image', 'video']).default('image'),
  caption: z.string().max(300).optional(),
  audience: z.enum(['everyone', 'close_friends']).default('everyone'),
});

const editStorySchema = z.object({
  caption: z.string().max(300).optional(),
  allowComments: z.boolean().optional(),
  isAiGenerated: z.boolean().optional(),
});

const storySettingsSchema = z.object({
  hiddenFromUserIds: z.array(z.string()).optional(),
  closeFriendsUserIds: z.array(z.string()).optional(),
  allowMessageReplies: z.enum(['followers', 'mutuals', 'off']).optional(),
  allowComments: z.enum(['everyone', 'followers', 'mutuals', 'off']).optional(),
  saveToGallery: z.boolean().optional(),
  saveToArchive: z.boolean().optional(),
  allowStoryReshare: z.boolean().optional(),
  allowMessageShare: z.boolean().optional(),
});

interface StorySettingsDoc {
  hiddenFromUserIds?: unknown[];
  closeFriendsUserIds?: unknown[];
  allowMessageReplies?: 'followers' | 'mutuals' | 'off';
  allowComments?: 'everyone' | 'followers' | 'mutuals' | 'off';
  saveToGallery?: boolean;
  saveToArchive?: boolean;
  allowStoryReshare?: boolean;
  allowMessageShare?: boolean;
}

function normalizeSettings(raw?: StorySettingsDoc) {
  return {
    hiddenFromUserIds: (raw?.hiddenFromUserIds ?? []).map(String),
    closeFriendsUserIds: (raw?.closeFriendsUserIds ?? []).map(String),
    allowMessageReplies: raw?.allowMessageReplies ?? 'mutuals',
    allowComments: raw?.allowComments ?? 'mutuals',
    saveToGallery: Boolean(raw?.saveToGallery),
    saveToArchive: raw?.saveToArchive !== false,
    allowStoryReshare: raw?.allowStoryReshare !== false,
    allowMessageShare: raw?.allowMessageShare !== false,
  };
}

async function checkAudienceRule(
  rule: 'everyone' | 'followers' | 'mutuals' | 'off',
  authorId: string,
  viewerId?: string
): Promise<boolean> {
  if (!viewerId) return false;
  if (viewerId === authorId) return true;
  if (rule === 'off') return false;
  if (rule === 'everyone') return true;
  const isFollower = Boolean(
    await FollowModel.exists({ followerId: viewerId, followingId: authorId, status: 'accepted' })
  );
  if (!isFollower) return false;
  if (rule === 'followers') return true;
  return Boolean(
    await FollowModel.exists({ followerId: authorId, followingId: viewerId, status: 'accepted' })
  );
}

async function invalidateStoryCaches(): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    const keys = await redis.keys('stories:*');
    if (keys.length > 0) await redis.del(...keys);
  } catch {
    // non-fatal cache invalidation
  }
}

function serializeOwnerStory(st: Record<string, unknown>) {
  const viewersList = Array.isArray(st.viewers) ? st.viewers : [];
  return {
    id: String(st._id),
    mediaUrl: st.mediaUrl,
    mediaType: (st.mediaType as string) ?? 'image',
    caption: (st.caption as string) ?? '',
    isArchived: Boolean(st.isArchived),
    allowComments: st.allowComments !== false,
    isAiGenerated: Boolean(st.isAiGenerated),
    expiresAt: st.expiresAt,
    createdAt: formatRelativeTime(st.createdAt as Date),
    viewersCount: viewersList.length,
    viewers: viewersList.map((v) => {
      const u = (v ?? {}) as Record<string, unknown>;
      return {
        id: String(u._id ?? ''),
        username: u.username ?? 'user',
        fullName: u.fullName ?? 'SWAYA User',
        avatarUrl: u.avatarUrl ?? '',
        isVerified: Boolean(u.isVerified),
      };
    }),
  };
}

storiesRouter.get('/feed', optionalAuth, async (req: AuthRequest, res) => {
  const redis = getRedis();
  const cacheKey = `stories:feed:${req.userId ?? 'anon'}`;
  if (redis) {
    const cached = await redis.get(cacheKey);
    if (cached) {
      res.json(JSON.parse(cached));
      return;
    }
  }

  const activeStories = await StoryModel.find({
    isArchived: false,
    expiresAt: { $gt: new Date() },
  })
    .read('secondaryPreferred')
    .sort({ createdAt: 1 })
    .populate('authorId', 'username fullName avatarUrl isVerified isOnline isPrivate storySettings')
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
    const settings = normalizeSettings(author.storySettings as StorySettingsDoc | undefined);

    // Enforce Private Account, Hide Story From & Close Friends
    if (req.userId && req.userId !== authorId) {
      if (author.isPrivate) {
        const isApprovedFollower = await FollowModel.exists({
          followerId: req.userId,
          followingId: authorId,
          status: 'accepted',
        });
        if (!isApprovedFollower) continue;
      }
      if (settings.hiddenFromUserIds.includes(req.userId)) continue;
      if (
        (st as { audience?: string }).audience === 'close_friends' &&
        !settings.closeFriendsUserIds.includes(req.userId)
      ) {
        continue;
      }
    } else if (!req.userId && (author.isPrivate || (st as { audience?: string }).audience === 'close_friends')) {
      continue;
    }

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

    const [canReply, canComment] = await Promise.all([
      checkAudienceRule(settings.allowMessageReplies, authorId, req.userId),
      st.allowComments === false
        ? Promise.resolve(false)
        : checkAudienceRule(settings.allowComments, authorId, req.userId),
    ]);

    if (!seenByViewer) entry.hasUnseen = true;
    entry.slides.push({
      id: String(st._id),
      mediaUrl: st.mediaUrl,
      type: st.mediaType ?? 'image',
      caption: st.caption ?? '',
      audience: (st as { audience?: string }).audience ?? 'everyone',
      canReply,
      canComment,
      canReshare: settings.allowStoryReshare,
      canMessageShare: settings.allowMessageShare,
      durationMs: 4500,
      createdAt: formatRelativeTime(st.createdAt as Date),
    });

    grouped.set(authorId, entry);
  }

  const payload = { stories: Array.from(grouped.values()) };
  if (redis) {
    await redis.set(cacheKey, JSON.stringify(payload), 'EX', 30);
  }
  res.json(payload);
});

async function handleGetMyActiveStories(req: AuthRequest, res: import('express').Response) {
  const mine = await StoryModel.find({
    authorId: req.userId!,
    isArchived: false,
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .populate('viewers', 'username fullName avatarUrl isVerified')
    .lean();

  res.json({
    stories: mine.map((st) => serializeOwnerStory(st as unknown as Record<string, unknown>)),
  });
}

storiesRouter.get('/me', requireAuth, handleGetMyActiveStories);
storiesRouter.get('/mine', requireAuth, handleGetMyActiveStories);

storiesRouter.get('/archive', requireAuth, async (req: AuthRequest, res) => {
  const archived = await StoryModel.find({
    authorId: req.userId!,
    isArchived: true,
  })
    .sort({ createdAt: -1 })
    .populate('viewers', 'username fullName avatarUrl isVerified')
    .lean();

  res.json({
    stories: archived.map((st) => serializeOwnerStory(st as unknown as Record<string, unknown>)),
  });
});

storiesRouter.get('/settings', requireAuth, async (req: AuthRequest, res) => {
  const user = await UserModel.findById(req.userId!)
    .select('storySettings')
    .populate('storySettings.hiddenFromUserIds', 'username fullName avatarUrl isVerified')
    .populate('storySettings.closeFriendsUserIds', 'username fullName avatarUrl isVerified')
    .lean<{ storySettings?: StorySettingsDoc }>();

  const raw = user?.storySettings;
  const mapUsers = (arr?: unknown[]) =>
    (arr ?? []).map((item) => {
      const u = (item ?? {}) as Record<string, unknown>;
      return {
        id: String(u._id ?? ''),
        username: u.username ?? 'user',
        fullName: u.fullName ?? 'SWAYA User',
        avatarUrl: u.avatarUrl ?? '',
        isVerified: Boolean(u.isVerified),
      };
    });

  const hiddenFromUsers = mapUsers(raw?.hiddenFromUserIds);
  const closeFriendsUsers = mapUsers(raw?.closeFriendsUserIds);

  res.json({
    settings: {
      ...normalizeSettings({
        ...raw,
        hiddenFromUserIds: hiddenFromUsers.map((u) => u.id),
        closeFriendsUserIds: closeFriendsUsers.map((u) => u.id),
      }),
      hiddenFromUsers,
      closeFriendsUsers,
    },
  });
});

storiesRouter.patch('/settings', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = storySettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updateFields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (v !== undefined) {
      updateFields[`storySettings.${k}`] = v;
    }
  }

  const updated = await UserModel.findByIdAndUpdate(
    req.userId!,
    { $set: updateFields },
    { new: true }
  )
    .select('storySettings')
    .populate('storySettings.hiddenFromUserIds', 'username fullName avatarUrl isVerified')
    .populate('storySettings.closeFriendsUserIds', 'username fullName avatarUrl isVerified')
    .lean<{ storySettings?: StorySettingsDoc }>();

  await invalidateStoryCaches();

  const raw = updated?.storySettings;
  const mapUsers = (arr?: unknown[]) =>
    (arr ?? []).map((item) => {
      const u = (item ?? {}) as Record<string, unknown>;
      return {
        id: String(u._id ?? ''),
        username: u.username ?? 'user',
        fullName: u.fullName ?? 'SWAYA User',
        avatarUrl: u.avatarUrl ?? '',
        isVerified: Boolean(u.isVerified),
      };
    });

  const hiddenFromUsers = mapUsers(raw?.hiddenFromUserIds);
  const closeFriendsUsers = mapUsers(raw?.closeFriendsUserIds);

  res.json({
    settings: {
      ...normalizeSettings({
        ...raw,
        hiddenFromUserIds: hiddenFromUsers.map((u) => u.id),
        closeFriendsUserIds: closeFriendsUsers.map((u) => u.id),
      }),
      hiddenFromUsers,
      closeFriendsUsers,
    },
  });
});

storiesRouter.post('/', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = createStorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const created = await StoryModel.create({
    authorId: req.userId!,
    mediaUrl: parsed.data.mediaUrl,
    mediaType: parsed.data.mediaType,
    caption: parsed.data.caption ?? '',
    audience: parsed.data.audience,
    isArchived: false,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  await invalidateStoryCaches();
  res.status(201).json({
    story: serializeOwnerStory(created.toObject() as unknown as Record<string, unknown>),
  });
});

storiesRouter.patch('/:id', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  if (!mongoose.isValidObjectId(storyId)) {
    res.status(400).json({ error: 'Invalid story ID' });
    return;
  }
  const parsed = editStorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const story = await StoryModel.findById(storyId);
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }
  if (String(story.authorId) !== req.userId) {
    res.status(403).json({ error: 'You can only edit your own story' });
    return;
  }

  if (parsed.data.caption !== undefined) story.caption = parsed.data.caption;
  if (parsed.data.allowComments !== undefined) story.allowComments = parsed.data.allowComments;
  if (parsed.data.isAiGenerated !== undefined) story.isAiGenerated = parsed.data.isAiGenerated;
  await story.save();
  await invalidateStoryCaches();

  res.json({
    story: serializeOwnerStory(story.toObject() as unknown as Record<string, unknown>),
  });
});

storiesRouter.patch('/:id/archive', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  if (!mongoose.isValidObjectId(storyId)) {
    res.status(400).json({ error: 'Invalid story ID' });
    return;
  }

  const story = await StoryModel.findById(storyId);
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }
  if (String(story.authorId) !== req.userId) {
    res.status(403).json({ error: 'You can only archive your own story' });
    return;
  }

  const nextArchived =
    typeof req.body?.isArchived === 'boolean' ? req.body.isArchived : !story.isArchived;
  story.isArchived = nextArchived;
  // If unarchiving an expired story, grant a fresh 24h active window
  if (!nextArchived && story.expiresAt.getTime() <= Date.now()) {
    story.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }
  await story.save();
  await invalidateStoryCaches();

  res.json({
    story: serializeOwnerStory(story.toObject() as unknown as Record<string, unknown>),
  });
});

storiesRouter.delete('/:id', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  if (!mongoose.isValidObjectId(storyId)) {
    res.status(400).json({ error: 'Invalid story ID' });
    return;
  }

  const story = await StoryModel.findById(storyId);
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }
  if (String(story.authorId) !== req.userId) {
    res.status(403).json({ error: 'You can only delete your own story' });
    return;
  }

  await story.deleteOne();
  await invalidateStoryCaches();
  res.json({ storyId, deleted: true });
});

storiesRouter.get('/:id/viewers', requireAuth, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  const story = await StoryModel.findById(storyId)
    .populate('viewers', 'username fullName avatarUrl isVerified')
    .lean<{ viewers?: Array<Record<string, unknown>> }>();
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }
  const viewers = (story.viewers ?? []).map((u) => ({
    id: String(u._id ?? ''),
    username: u.username ?? 'user',
    fullName: u.fullName ?? 'SWAYA User',
    avatarUrl: u.avatarUrl ?? '',
    isVerified: Boolean(u.isVerified),
  }));
  res.json({ storyId, viewersCount: viewers.length, viewers });
});

storiesRouter.post('/:id/reply', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  const kind = req.body?.kind === 'comment' ? 'comment' : 'reply';
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text) {
    res.status(400).json({ error: 'Reply text is required' });
    return;
  }

  const story = await StoryModel.findById(storyId).lean<{
    authorId: unknown;
    audience?: string;
    allowComments?: boolean;
  }>();
  if (!story) {
    res.status(404).json({ error: 'Story not found' });
    return;
  }

  const authorId = String(story.authorId);
  const author = await UserModel.findById(authorId)
    .select('storySettings')
    .lean<{ storySettings?: StorySettingsDoc }>();
  const settings = normalizeSettings(author?.storySettings);

  if (req.userId !== authorId) {
    if (settings.hiddenFromUserIds.includes(req.userId!)) {
      res.status(403).json({ error: 'You do not have permission to view or reply to this story' });
      return;
    }
    if (
      story.audience === 'close_friends' &&
      !settings.closeFriendsUserIds.includes(req.userId!)
    ) {
      res.status(403).json({ error: 'This story is shared with Close Friends only' });
      return;
    }
  }

  if (kind === 'comment') {
    if (story.allowComments === false) {
      res.status(403).json({ error: 'Commenting is turned off for this story' });
      return;
    }
    const allowed = await checkAudienceRule(settings.allowComments, authorId, req.userId);
    if (!allowed) {
      res.status(403).json({ error: 'You are not allowed to comment on this story' });
      return;
    }
  } else {
    const allowed = await checkAudienceRule(settings.allowMessageReplies, authorId, req.userId);
    if (!allowed) {
      res.status(403).json({ error: 'Story replies are restricted by the author' });
      return;
    }
  }

  res.status(201).json({ ok: true, storyId, kind, text });
});

storiesRouter.post('/:id/view', requireAuth, async (req: AuthRequest, res) => {
  const storyId = String(req.params.id);
  const viewerId = req.userId!;
  const updated = await StoryModel.findByIdAndUpdate(
    storyId,
    { $addToSet: { viewers: viewerId } },
    { new: true }
  )
    .select('viewers')
    .lean<{ viewers?: unknown[] }>();

  const redis = getRedis();
  if (redis) {
    const key = `story:viewed:${storyId}`;
    await redis.sadd(key, viewerId);
    await redis.expire(key, 60 * 60 * 24);
  }

  const viewersCount = updated?.viewers?.length ?? 1;
  emitStoryViewUpdate(storyId, viewersCount);
  res.json({ storyId, viewed: true, viewersCount });
});
