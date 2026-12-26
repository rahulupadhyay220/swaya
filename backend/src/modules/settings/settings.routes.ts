import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { UserModel } from '../../models/User.js';
import { FollowModel } from '../../models/Follow.js';
import { PostModel } from '../../models/Post.js';
import { getRedis } from '../../config/redis.js';
import { requireAuth, signAccessToken, type AuthRequest } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';

export const settingsRouter = Router();

const USERNAME_REGEX = /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{3,30}(?<!\.)$/;

function mapPopulatedUsers(arr: unknown) {
  if (!Array.isArray(arr)) return [];
  return arr.map((item) => {
    const u = (item ?? {}) as Record<string, unknown>;
    return {
      id: String(u._id ?? ''),
      username: String(u.username ?? 'user'),
      fullName: String(u.fullName ?? 'SWAYA User'),
      avatarUrl: String(u.avatarUrl ?? ''),
      isVerified: Boolean(u.isVerified),
    };
  });
}

function serializeFullSettings(user: Record<string, unknown>) {
  const s = (user.settings ?? {}) as Record<string, Record<string, unknown>>;
  const story = (user.storySettings ?? {}) as Record<string, unknown>;
  const account = s.account ?? {};
  const notifications = s.notifications ?? {};
  const privacy = s.privacy ?? {};
  const interactions = s.interactions ?? {};

  const blockedUsers = mapPopulatedUsers(privacy.blockedUserIds);
  const restrictedUsers = mapPopulatedUsers(privacy.restrictedUserIds);
  const closeFriendsUsers = mapPopulatedUsers(
    (privacy.closeFriendsUserIds as unknown[])?.length
      ? privacy.closeFriendsUserIds
      : story.closeFriendsUserIds
  );
  const blockedCommentUsers = mapPopulatedUsers(interactions.blockedCommentUserIds);

  return {
    profile: {
      id: String(user._id),
      username: String(user.username ?? ''),
      email: String(user.email ?? ''),
      fullName: String(user.fullName ?? ''),
      bio: String(user.bio ?? ''),
      website: String(user.website ?? ''),
      pronouns: String(user.pronouns ?? ''),
      avatarUrl: String(user.avatarUrl ?? ''),
      coverUrl: String(user.coverUrl ?? ''),
      isVerified: Boolean(user.isVerified),
    },
    account: {
      phone: String(account.phone ?? ''),
      dateOfBirth: account.dateOfBirth ? new Date(account.dateOfBirth as string).toISOString().slice(0, 10) : '',
      crossProfileEnabled: Boolean(account.crossProfileEnabled),
      twoFactorEnabled: Boolean(account.twoFactorEnabled),
      activeSessions: Array.isArray(user.refreshTokens) ? Math.max(1, user.refreshTokens.length) : 1,
    },
    notifications: {
      pauseAll: Boolean(notifications.pauseAll),
      likes: notifications.likes !== false,
      comments: notifications.comments !== false,
      commentLikes: notifications.commentLikes !== false,
      follows: notifications.follows !== false,
      followRequests: notifications.followRequests !== false,
      messages: notifications.messages !== false,
      storyReplies: notifications.storyReplies !== false,
      mentions: notifications.mentions !== false,
      tags: notifications.tags !== false,
      emailUpdates: Boolean(notifications.emailUpdates),
    },
    privacy: {
      isPrivate: Boolean(privacy.isPrivate ?? user.isPrivate),
      blockedUserIds: blockedUsers.map((u) => u.id),
      blockedUsers,
      restrictedUserIds: restrictedUsers.map((u) => u.id),
      restrictedUsers,
      closeFriendsUserIds: closeFriendsUsers.map((u) => u.id),
      closeFriendsUsers,
      liveEnabled: privacy.liveEnabled !== false,
      shareLocationHistory: Boolean(privacy.shareLocationHistory),
    },
    interactions: {
      messageRequestsFrom: (interactions.messageRequestsFrom as string) ?? 'everyone',
      groupChatAddFrom: (interactions.groupChatAddFrom as string) ?? 'everyone',
      allowMessageReplies: (story.allowMessageReplies as string) ?? 'mutuals',
      allowTagsFrom: (interactions.allowTagsFrom as string) ?? 'everyone',
      manuallyApproveTags: Boolean(interactions.manuallyApproveTags),
      allowMentionsFrom: (interactions.allowMentionsFrom as string) ?? 'everyone',
      allowCommentsFrom: (interactions.allowCommentsFrom as string) ?? 'everyone',
      blockedCommentUserIds: blockedCommentUsers.map((u) => u.id),
      blockedCommentUsers,
      allowPostReshare: interactions.allowPostReshare !== false,
      allowMessageShare: story.allowMessageShare !== false,
      allowReelDownload: interactions.allowReelDownload !== false,
      hideOffensiveComments: interactions.hideOffensiveComments !== false,
      hideOffensiveMessages: interactions.hideOffensiveMessages !== false,
      customHiddenWords: Array.isArray(interactions.customHiddenWords)
        ? (interactions.customHiddenWords as string[])
        : [],
    },
  };
}

async function fetchPopulatedSettings(userId: string) {
  return UserModel.findById(userId)
    .select('+refreshTokens')
    .populate('settings.privacy.blockedUserIds', 'username fullName avatarUrl isVerified')
    .populate('settings.privacy.restrictedUserIds', 'username fullName avatarUrl isVerified')
    .populate('settings.privacy.closeFriendsUserIds', 'username fullName avatarUrl isVerified')
    .populate('storySettings.closeFriendsUserIds', 'username fullName avatarUrl isVerified')
    .populate('settings.interactions.blockedCommentUserIds', 'username fullName avatarUrl isVerified')
    .lean<Record<string, unknown>>();
}

settingsRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  const user = await fetchPopulatedSettings(req.userId!);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ settings: serializeFullSettings(user) });
});

const patchSettingsSchema = z.object({
  profile: z
    .object({
      fullName: z.string().trim().min(1).max(80).optional(),
      username: z.string().trim().regex(USERNAME_REGEX, 'Invalid username format').optional(),
      email: z.string().trim().email('Invalid email address').optional(),
      bio: z.string().max(160).optional(),
      website: z.string().max(200).optional(),
      pronouns: z.string().max(40).optional(),
      avatarUrl: z.string().max(2_000_000).optional(),
      coverUrl: z.string().max(2_000_000).optional(),
    })
    .optional(),
  account: z
    .object({
      phone: z.string().max(30).optional(),
      dateOfBirth: z.string().optional(),
      crossProfileEnabled: z.boolean().optional(),
      twoFactorEnabled: z.boolean().optional(),
    })
    .optional(),
  notifications: z.record(z.boolean()).optional(),
  privacy: z
    .object({
      isPrivate: z.boolean().optional(),
      blockedUserIds: z.array(z.string()).optional(),
      restrictedUserIds: z.array(z.string()).optional(),
      closeFriendsUserIds: z.array(z.string()).optional(),
      liveEnabled: z.boolean().optional(),
      shareLocationHistory: z.boolean().optional(),
    })
    .optional(),
  interactions: z
    .object({
      messageRequestsFrom: z.enum(['everyone', 'followers', 'off']).optional(),
      groupChatAddFrom: z.enum(['everyone', 'followers']).optional(),
      allowMessageReplies: z.enum(['followers', 'mutuals', 'off']).optional(),
      allowTagsFrom: z.enum(['everyone', 'following', 'no_one']).optional(),
      manuallyApproveTags: z.boolean().optional(),
      allowMentionsFrom: z.enum(['everyone', 'following', 'no_one']).optional(),
      allowCommentsFrom: z.enum(['everyone', 'following', 'followers', 'mutuals']).optional(),
      blockedCommentUserIds: z.array(z.string()).optional(),
      allowPostReshare: z.boolean().optional(),
      allowMessageShare: z.boolean().optional(),
      allowReelDownload: z.boolean().optional(),
      hideOffensiveComments: z.boolean().optional(),
      hideOffensiveMessages: z.boolean().optional(),
      customHiddenWords: z.array(z.string().trim().toLowerCase()).optional(),
    })
    .optional(),
});

settingsRouter.patch('/', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = patchSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updates: Record<string, unknown> = {};
  const { profile, account, notifications, privacy, interactions } = parsed.data;

  if (profile) {
    if (profile.username !== undefined) {
      const nextUsername = profile.username.toLowerCase();
      const taken = await UserModel.exists({ username: nextUsername, _id: { $ne: req.userId } });
      if (taken) {
        res.status(409).json({ error: 'That username is already taken' });
        return;
      }
      updates.username = nextUsername;
    }
    if (profile.email !== undefined) {
      const nextEmail = profile.email.toLowerCase();
      const taken = await UserModel.exists({ email: nextEmail, _id: { $ne: req.userId } });
      if (taken) {
        res.status(409).json({ error: 'That email is already registered' });
        return;
      }
      updates.email = nextEmail;
    }
    if (profile.fullName !== undefined) updates.fullName = profile.fullName;
    if (profile.bio !== undefined) updates.bio = profile.bio;
    if (profile.website !== undefined) updates.website = profile.website;
    if (profile.pronouns !== undefined) updates.pronouns = profile.pronouns;
    if (profile.avatarUrl !== undefined) updates.avatarUrl = profile.avatarUrl;
    if (profile.coverUrl !== undefined) updates.coverUrl = profile.coverUrl;
  }

  if (account) {
    if (account.phone !== undefined) updates['settings.account.phone'] = account.phone;
    if (account.dateOfBirth !== undefined) {
      updates['settings.account.dateOfBirth'] = account.dateOfBirth ? new Date(account.dateOfBirth) : null;
    }
    if (account.crossProfileEnabled !== undefined) {
      updates['settings.account.crossProfileEnabled'] = account.crossProfileEnabled;
    }
    if (account.twoFactorEnabled !== undefined) {
      updates['settings.account.twoFactorEnabled'] = account.twoFactorEnabled;
    }
  }

  if (notifications) {
    for (const [k, v] of Object.entries(notifications)) {
      updates[`settings.notifications.${k}`] = v;
    }
  }

  if (privacy) {
    for (const [k, v] of Object.entries(privacy)) {
      if (v !== undefined) {
        updates[`settings.privacy.${k}`] = v;
      }
    }
    if (privacy.isPrivate !== undefined) {
      updates.isPrivate = privacy.isPrivate;
      if (privacy.isPrivate === true) {
        updates['settings.interactions.allowPostReshare'] = false;
        updates['settings.interactions.allowReelDownload'] = false;
        await PostModel.updateMany({ authorId: req.userId! }, { $set: { allowReuse: false } });
        const redis = getRedis();
        if (redis) {
          await redis.set(`private:grace:${req.userId}`, '1', 'EX', 60 * 60 * 24);
        }
      } else if (privacy.isPrivate === false) {
        const redis = getRedis();
        const within24h = redis ? await redis.get(`private:grace:${req.userId}`) : null;
        if (within24h) {
          await PostModel.updateMany({ authorId: req.userId! }, { $set: { allowReuse: true } });
          await redis?.del(`private:grace:${req.userId}`);
        }
        const pendingFollows = await FollowModel.find({
          followingId: req.userId!,
          status: 'pending',
          isFlagged: { $ne: true },
        }).lean();
        if (pendingFollows.length > 0) {
          await FollowModel.updateMany(
            { followingId: req.userId!, status: 'pending', isFlagged: { $ne: true } },
            { $set: { status: 'accepted' } }
          );
          await UserModel.updateOne(
            { _id: req.userId! },
            { $inc: { followersCount: pendingFollows.length } }
          );
          await UserModel.updateMany(
            { _id: { $in: pendingFollows.map((f) => f.followerId) } },
            { $inc: { followingCount: 1 } }
          );
        }
      }
    }
    if (privacy.closeFriendsUserIds !== undefined) {
      updates['storySettings.closeFriendsUserIds'] = privacy.closeFriendsUserIds;
    }
  }

  if (interactions) {
    for (const [k, v] of Object.entries(interactions)) {
      if (v === undefined) continue;
      if (k === 'allowMessageReplies') {
        updates['storySettings.allowMessageReplies'] = v;
      } else if (k === 'allowMessageShare') {
        updates['storySettings.allowMessageShare'] = v;
      } else {
        updates[`settings.interactions.${k}`] = v;
      }
    }
  }

  await UserModel.updateOne({ _id: req.userId }, { $set: updates });

  const redis = getRedis();
  if (redis) {
    await redis.del(`user:profile:${req.userId}`).catch(() => undefined);
    const storyKeys = await redis.keys('stories:*').catch(() => []);
    if (storyKeys.length > 0) await redis.del(...storyKeys).catch(() => undefined);
  }

  const fresh = await fetchPopulatedSettings(req.userId!);
  res.json({ settings: serializeFullSettings(fresh!) });
});

settingsRouter.post('/password', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6, 'New password must be at least 6 characters').max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const user = await UserModel.findById(req.userId).select('+passwordHash');
  if (!user || !user.passwordHash) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const ok = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, 10);
  const freshToken = signAccessToken(String(user._id));
  await UserModel.updateOne(
    { _id: user._id },
    { $set: { passwordHash: newHash, refreshTokens: [freshToken] } }
  );

  res.json({ ok: true, token: freshToken });
});

settingsRouter.post('/block/:userId', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const targetId = String(req.params.userId);
  const myId = req.userId!;
  if (!mongoose.isValidObjectId(targetId) || targetId === myId) {
    res.status(400).json({ error: 'Invalid user ID' });
    return;
  }

  await UserModel.updateOne(
    { _id: myId },
    { $addToSet: { 'settings.privacy.blockedUserIds': targetId } }
  );

  // Remove mutual follows when blocking
  const [f1, f2] = await Promise.all([
    FollowModel.findOneAndDelete({ followerId: myId, followingId: targetId }),
    FollowModel.findOneAndDelete({ followerId: targetId, followingId: myId }),
  ]);
  if (f1?.status === 'accepted') {
    await Promise.all([
      UserModel.updateOne({ _id: myId, followingCount: { $gt: 0 } }, { $inc: { followingCount: -1 } }),
      UserModel.updateOne({ _id: targetId, followersCount: { $gt: 0 } }, { $inc: { followersCount: -1 } }),
    ]);
  }
  if (f2?.status === 'accepted') {
    await Promise.all([
      UserModel.updateOne({ _id: targetId, followingCount: { $gt: 0 } }, { $inc: { followingCount: -1 } }),
      UserModel.updateOne({ _id: myId, followersCount: { $gt: 0 } }, { $inc: { followersCount: -1 } }),
    ]);
  }

  const fresh = await fetchPopulatedSettings(myId);
  res.json({ settings: serializeFullSettings(fresh!) });
});

settingsRouter.delete('/block/:userId', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const targetId = String(req.params.userId);
  const myId = req.userId!;
  await UserModel.updateOne(
    { _id: myId },
    { $pull: { 'settings.privacy.blockedUserIds': targetId } }
  );
  const fresh = await fetchPopulatedSettings(myId);
  res.json({ settings: serializeFullSettings(fresh!) });
});
