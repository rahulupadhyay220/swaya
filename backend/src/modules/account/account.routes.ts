import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import { z } from 'zod';
import { UserModel } from '../../models/User.js';
import { PostModel } from '../../models/Post.js';
import { StoryModel } from '../../models/Story.js';
import { getRedis } from '../../config/redis.js';
import { requireAuth, signAccessToken, type AuthRequest } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import {
  deleteEphemeralCode,
  getEphemeralCode,
  setEphemeralCode,
} from '../../utils/sessionHelper.js';

export const accountRouter = Router();

function serializeAccount(user: Record<string, unknown>, currentSid?: string) {
  const emailsRaw = Array.isArray(user.emails) && user.emails.length > 0
    ? (user.emails as Array<Record<string, unknown>>)
    : user.email
      ? [{ value: user.email, isPrimary: true, isVerified: true }]
      : [];

  const settings = (user.settings ?? {}) as { account?: { phone?: string; twoFactorEnabled?: boolean } };
  const phonesRaw = Array.isArray(user.phones) && user.phones.length > 0
    ? (user.phones as Array<Record<string, unknown>>)
    : settings.account?.phone
      ? [{ value: settings.account.phone, isPrimary: true, isVerified: true }]
      : [];

  const twoFactor = (user.twoFactor ?? {}) as {
    enabled?: boolean;
    method?: string;
    totpSecret?: string;
    backupCodes?: string[];
    trustedDevices?: Array<Record<string, unknown>>;
  };
  const sessions = Array.isArray(user.sessions) ? (user.sessions as Array<Record<string, unknown>>) : [];

  const twoFactorEnabled = Boolean(twoFactor.enabled ?? settings.account?.twoFactorEnabled);
  const hasPhone = phonesRaw.length > 0;
  const recommendedActions: string[] = [];
  if (!twoFactorEnabled) recommendedActions.push('Turn on two-factor authentication');
  if (!hasPhone) recommendedActions.push('Add a recovery phone number');

  return {
    id: String(user._id),
    username: String(user.username ?? ''),
    fullName: String(user.fullName ?? ''),
    email: String(user.email ?? ''),
    avatarUrl: String(user.avatarUrl ?? ''),
    passwordUpdatedAt: user.passwordUpdatedAt
      ? new Date(user.passwordUpdatedAt as string).toISOString()
      : new Date().toISOString(),
    emails: emailsRaw.map((e) => ({
      value: String(e.value),
      isPrimary: Boolean(e.isPrimary),
      isVerified: Boolean(e.isVerified),
    })),
    phones: phonesRaw.map((p) => ({
      value: String(p.value),
      isPrimary: Boolean(p.isPrimary),
      isVerified: Boolean(p.isVerified),
    })),
    twoFactor: {
      enabled: twoFactorEnabled,
      method: twoFactor.method ?? 'otp_email',
      hasTotpSecret: Boolean(twoFactor.totpSecret),
      backupCodesCount: Array.isArray(twoFactor.backupCodes) ? twoFactor.backupCodes.length : 0,
      trustedDevices: (twoFactor.trustedDevices ?? []).map((d) => ({
        deviceId: String(d.deviceId ?? ''),
        name: String(d.name ?? 'Trusted device'),
        addedAt: d.addedAt ? new Date(d.addedAt as string).toISOString() : '',
      })),
    },
    sessions: sessions
      .map((s) => ({
        sessionId: String(s.sessionId),
        deviceName: String(s.deviceName ?? 'Web Browser'),
        platform: String(s.platform ?? 'Web'),
        location: String(s.location ?? 'Active network'),
        lastActiveAt: s.lastActiveAt ? new Date(s.lastActiveAt as string).toISOString() : '',
        isCurrent: Boolean(currentSid && String(s.sessionId) === currentSid),
      }))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent)),
    securityCheckup: {
      recommendedCount: recommendedActions.length,
      recommendedActions,
    },
  };
}

accountRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  const user = await UserModel.findById(req.userId!)
    .select('+twoFactor.backupCodes +twoFactor.totpSecret')
    .lean<Record<string, unknown>>();
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ account: serializeAccount(user, req.sessionId) });
});

accountRouter.post('/contact/send-otp', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const schema = z.object({
    type: z.enum(['email', 'phone']),
    value: z.string().trim().min(4).max(120),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email address or phone number' });
    return;
  }

  const normalized =
    parsed.data.type === 'email' ? parsed.data.value.toLowerCase() : parsed.data.value;

  if (parsed.data.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    res.status(400).json({ error: 'Invalid email address' });
    return;
  }

  const otp = String(crypto.randomInt(100000, 999999));
  const key = `otp:contact:${req.userId}:${parsed.data.type}:${normalized}`;
  await setEphemeralCode(key, otp, 600);

  console.log(`[SWAYA Contact OTP] ${parsed.data.type}=${normalized} -> code=${otp}`);

  res.json({
    ok: true,
    type: parsed.data.type,
    value: normalized,
    ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
  });
});

accountRouter.post('/contact/verify-otp', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const schema = z.object({
    type: z.enum(['email', 'phone']),
    value: z.string().trim().min(4).max(120),
    otp: z.string().trim().length(6),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid 6-digit verification code' });
    return;
  }

  const normalized =
    parsed.data.type === 'email' ? parsed.data.value.toLowerCase() : parsed.data.value;
  const key = `otp:contact:${req.userId}:${parsed.data.type}:${normalized}`;
  const expected = await getEphemeralCode(key);

  if (!expected || expected !== parsed.data.otp) {
    res.status(400).json({ error: 'Invalid or expired verification code' });
    return;
  }
  await deleteEphemeralCode(key);

  const user = await UserModel.findById(req.userId!);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (parsed.data.type === 'email') {
    const taken = await UserModel.exists({ email: normalized, _id: { $ne: user._id } });
    if (taken) {
      res.status(409).json({ error: 'This email is already linked to another account' });
      return;
    }
    const existing = user.emails.find((e: { value: string }) => e.value === normalized);
    if (!existing) {
      user.emails.push({
        value: normalized,
        isPrimary: user.emails.length === 0,
        isVerified: true,
        verifiedAt: new Date(),
      });
    } else {
      existing.isVerified = true;
      existing.verifiedAt = new Date();
    }
  } else {
    const existing = user.phones.find((p: { value: string }) => p.value === normalized);
    if (!existing) {
      user.phones.push({
        value: normalized,
        isPrimary: user.phones.length === 0,
        isVerified: true,
        verifiedAt: new Date(),
      });
    } else {
      existing.isVerified = true;
      existing.verifiedAt = new Date();
    }
    if (!user.settings) user.settings = {} as never;
    if (user.settings?.account && !user.settings.account.phone) {
      user.settings.account.phone = normalized;
    }
  }

  await user.save();
  const fresh = await UserModel.findById(user._id)
    .select('+twoFactor.backupCodes')
    .lean<Record<string, unknown>>();
  res.json({ account: serializeAccount(fresh!, req.sessionId) });
});

accountRouter.delete('/contact', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const type = req.body?.type === 'phone' ? 'phone' : 'email';
  const value = typeof req.body?.value === 'string' ? req.body.value.trim() : '';
  if (!value) {
    res.status(400).json({ error: 'Contact value is required' });
    return;
  }

  if (type === 'email') {
    await UserModel.updateOne(
      { _id: req.userId, email: { $ne: value.toLowerCase() } },
      { $pull: { emails: { value: value.toLowerCase(), isPrimary: false } } }
    );
  } else {
    await UserModel.updateOne({ _id: req.userId }, { $pull: { phones: { value } } });
  }

  const fresh = await UserModel.findById(req.userId!)
    .select('+twoFactor.backupCodes')
    .lean<Record<string, unknown>>();
  res.json({ account: serializeAccount(fresh!, req.sessionId) });
});

accountRouter.post('/password', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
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
  const newSid = req.sessionId ?? crypto.randomUUID();
  const freshToken = signAccessToken(String(user._id), newSid);

  await UserModel.updateOne(
    { _id: user._id },
    {
      $set: {
        passwordHash: newHash,
        passwordUpdatedAt: new Date(),
        refreshTokens: [freshToken],
      },
    }
  );

  const fresh = await UserModel.findById(user._id)
    .select('+twoFactor.backupCodes')
    .lean<Record<string, unknown>>();
  res.json({ ok: true, token: freshToken, account: serializeAccount(fresh!, newSid) });
});

accountRouter.patch('/2fa', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const schema = z.object({
    enabled: z.boolean().optional(),
    method: z.enum(['otp_email', 'otp_sms', 'auth_app']).optional(),
    regenerateBackupCodes: z.boolean().optional(),
    removeTrustedDeviceId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.enabled !== undefined) {
    updates['twoFactor.enabled'] = parsed.data.enabled;
    updates['settings.account.twoFactorEnabled'] = parsed.data.enabled;
  }
  if (parsed.data.method !== undefined) {
    updates['twoFactor.method'] = parsed.data.method;
  }

  let generatedBackupCodes: string[] | undefined;
  if (parsed.data.regenerateBackupCodes) {
    generatedBackupCodes = Array.from({ length: 8 }, () =>
      `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`
    );
    updates['twoFactor.backupCodes'] = generatedBackupCodes.map((c) =>
      crypto.createHash('sha256').update(c).digest('hex')
    );
  }

  if (Object.keys(updates).length > 0) {
    await UserModel.updateOne({ _id: req.userId }, { $set: updates });
  }

  if (parsed.data.removeTrustedDeviceId) {
    await UserModel.updateOne(
      { _id: req.userId },
      { $pull: { 'twoFactor.trustedDevices': { deviceId: parsed.data.removeTrustedDeviceId } } }
    );
  }

  const fresh = await UserModel.findById(req.userId!)
    .select('+twoFactor.backupCodes +twoFactor.totpSecret')
    .lean<Record<string, unknown>>();
  res.json({
    account: serializeAccount(fresh!, req.sessionId),
    ...(generatedBackupCodes ? { backupCodes: generatedBackupCodes } : {}),
  });
});

accountRouter.post('/2fa/totp/setup', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const user = await UserModel.findById(req.userId!).select('username email').lean<{
    username?: string;
    email?: string;
  }>();
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const secret = generateSecret();
  const label = user.username || user.email || 'swaya-user';
  const otpauthUri = generateURI({ issuer: 'SWAYA', label, secret });
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, { width: 220, margin: 1 });

  await setEphemeralCode(`2fa:totp:pending:${req.userId}`, secret, 600);
  res.json({ secret, qrDataUrl, otpauthUri });
});

accountRouter.post('/2fa/totp/verify', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\s+/g, '') : '';
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app' });
    return;
  }

  const pendingKey = `2fa:totp:pending:${req.userId}`;
  const secret = await getEphemeralCode(pendingKey);
  if (!secret) {
    res.status(400).json({ error: 'Authenticator setup expired. Generate a new QR code.' });
    return;
  }

  const check = verifySync({ token: code, secret });
  if (!check.valid) {
    res.status(400).json({ error: 'Invalid 6-digit authenticator code. Try again.' });
    return;
  }

  await deleteEphemeralCode(pendingKey);
  await UserModel.updateOne(
    { _id: req.userId },
    {
      $set: {
        'twoFactor.enabled': true,
        'twoFactor.method': 'auth_app',
        'twoFactor.totpSecret': secret,
        'settings.account.twoFactorEnabled': true,
      },
    }
  );

  const fresh = await UserModel.findById(req.userId!)
    .select('+twoFactor.backupCodes +twoFactor.totpSecret')
    .lean<Record<string, unknown>>();
  res.json({ ok: true, account: serializeAccount(fresh!, req.sessionId) });
});

accountRouter.post('/sessions/logout', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const sessionIds = Array.isArray(req.body?.sessionIds) ? (req.body.sessionIds as string[]) : [];
  if (sessionIds.length === 0) {
    res.status(400).json({ error: 'Select at least one device to log out' });
    return;
  }

  await UserModel.updateOne(
    { _id: req.userId },
    { $pull: { sessions: { sessionId: { $in: sessionIds } } } }
  );

  const redis = getRedis();
  if (redis) {
    const pipeline = redis.pipeline();
    for (const sid of sessionIds) {
      pipeline.set(`revoked:session:${sid}`, '1', 'EX', 60 * 60 * 24 * 10);
    }
    await pipeline.exec();
  }

  const fresh = await UserModel.findById(req.userId!)
    .select('+twoFactor.backupCodes')
    .lean<Record<string, unknown>>();
  res.json({
    ok: true,
    loggedOutCurrent: Boolean(req.sessionId && sessionIds.includes(req.sessionId)),
    account: serializeAccount(fresh!, req.sessionId),
  });
});

accountRouter.get('/export', requireAuth, async (req: AuthRequest, res) => {
  const [user, posts, stories] = await Promise.all([
    UserModel.findById(req.userId!).lean(),
    PostModel.find({ authorId: req.userId! }).lean(),
    StoryModel.find({ authorId: req.userId! }).lean(),
  ]);
  res.json({
    exportedAt: new Date().toISOString(),
    platform: 'SWAYA',
    user,
    posts,
    stories,
  });
});

accountRouter.post('/deactivate', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  await UserModel.updateOne(
    { _id: req.userId },
    { $set: { isOnline: false, sessions: [], refreshTokens: [] } }
  );
  res.json({ ok: true });
});
