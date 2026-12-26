import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { verifySync } from 'otplib';
import { z } from 'zod';
import { UserModel } from '../../models/User.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { requireAuth, signAccessToken, type AuthRequest } from '../../middleware/auth.js';
import {
  deleteEphemeralCode,
  getEphemeralCode,
  maskContact,
  parseDeviceInfo,
  setEphemeralCode,
} from '../../utils/sessionHelper.js';

export const authRouter = Router();

const SWAYA_USERNAME_REGEX = /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{3,30}(?<!\.)$/;

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(
      SWAYA_USERNAME_REGEX,
      'Usernames can only use letters, numbers, underscores, and periods (no @ or spaces, and cannot start/end with a period)'
    ),
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  fullName: z.string().trim().min(1, 'Full name is required').max(80),
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required').optional(),
  email: z.string().trim().min(1).optional(),
  password: z.string().min(1, 'Password is required'),
  twoFactorCode: z.string().trim().optional(),
  trustedDeviceId: z.string().trim().optional(),
  rememberDevice: z.boolean().optional(),
});

function serializeUser(u: Record<string, unknown>) {
  return {
    id: String(u._id),
    username: u.username,
    email: u.email,
    fullName: u.fullName,
    bio: u.bio ?? '',
    avatarUrl: u.avatarUrl ?? '',
    coverUrl: u.coverUrl ?? '',
    isVerified: Boolean(u.isVerified),
    followersCount: u.followersCount ?? 0,
    followingCount: u.followingCount ?? 0,
    postsCount: u.postsCount ?? 0,
  };
}

authRouter.post('/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const username = parsed.data.username.trim().toLowerCase();
  const email = parsed.data.email.trim().toLowerCase();
  const { password, fullName } = parsed.data;
  const existing = await UserModel.findOne({ $or: [{ email }, { username }] }).lean();
  if (existing) {
    res.status(409).json({ error: 'Username or email already exists' });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const sessionId = crypto.randomUUID();
  const device = parseDeviceInfo(req.headers['user-agent'], req.ip);
  const created = await UserModel.create({
    username,
    email,
    passwordHash,
    fullName,
    avatarUrl: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(username)}`,
    isOnline: true,
    emails: [{ value: email, isPrimary: true, isVerified: true, verifiedAt: new Date() }],
    sessions: [{ sessionId, ...device, lastActiveAt: new Date() }],
  });

  const token = signAccessToken(String(created._id), sessionId);
  await UserModel.updateOne({ _id: created._id }, { $push: { refreshTokens: token } });
  res.status(201).json({ token, user: serializeUser(created.toObject()) });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const rawIdentifier = (parsed.data.identifier ?? parsed.data.email ?? '').trim().toLowerCase().replace(/^@/, '');
  const { password } = parsed.data;
  if (!rawIdentifier) {
    res.status(400).json({ error: 'Username or email is required' });
    return;
  }

  const user = await UserModel.findOne({
    $or: [{ email: rawIdentifier }, { 'emails.value': rawIdentifier }, { username: rawIdentifier }],
  }).select('+passwordHash +twoFactor.backupCodes +twoFactor.totpSecret');
  if (!user || !user.passwordHash) {
    res.status(401).json({ error: 'Invalid username/email or password' });
    return;
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Invalid username/email or password' });
    return;
  }

  const twoFactor = (user.twoFactor ?? {}) as {
    enabled?: boolean;
    method?: string;
    totpSecret?: string;
    backupCodes?: string[];
    trustedDevices?: Array<{ deviceId: string }>;
  };
  const twoFactorEnabled = Boolean(twoFactor.enabled ?? user.settings?.account?.twoFactorEnabled);
  const isTrusted =
    Boolean(parsed.data.trustedDeviceId) &&
    (twoFactor.trustedDevices ?? []).some((d) => d.deviceId === parsed.data.trustedDeviceId);

  if (twoFactorEnabled && !isTrusted) {
    const code = parsed.data.twoFactorCode?.replace(/\s+/g, '').trim();
    const usingAuthApp = twoFactor.method === 'auth_app' && Boolean(twoFactor.totpSecret);
    const otpKey = `2fa:login:${String(user._id)}`;

    if (!code) {
      if (usingAuthApp) {
        res.json({
          requires2FA: true,
          method: 'auth_app',
          maskedContact: 'Authenticator App (Google Authenticator / Duo)',
        });
        return;
      }
      const otp = String(crypto.randomInt(100000, 999999));
      await setEphemeralCode(otpKey, otp, 300);
      const contact = user.phones?.[0]?.value || user.settings?.account?.phone || user.email;
      console.log(`[SWAYA 2FA OTP] user=${user.username} -> code=${otp}`);
      res.json({
        requires2FA: true,
        method: twoFactor.method ?? 'otp_email',
        maskedContact: maskContact(String(contact)),
        ...(process.env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
      });
      return;
    }

    const isTotpMatch =
      usingAuthApp && twoFactor.totpSecret
        ? verifySync({ token: code, secret: twoFactor.totpSecret }).valid
        : false;
    const expectedOtp = !usingAuthApp ? await getEphemeralCode(otpKey) : null;
    const isOtpMatch = Boolean(expectedOtp && expectedOtp === code);
    const backupCodes = twoFactor.backupCodes ?? [];
    const hashedInputCode = crypto.createHash('sha256').update(code.toUpperCase()).digest('hex');
    const isBackupMatch =
      backupCodes.includes(hashedInputCode) || backupCodes.includes(code.toUpperCase());

    if (!isTotpMatch && !isOtpMatch && !isBackupMatch) {
      res.status(401).json({ error: 'Invalid or expired two-factor authentication code' });
      return;
    }
    if (isOtpMatch) await deleteEphemeralCode(otpKey);
    if (isBackupMatch) {
      await UserModel.updateOne(
        { _id: user._id },
        { $pull: { 'twoFactor.backupCodes': { $in: [hashedInputCode, code.toUpperCase()] } } }
      );
    }
  }

  const sessionId = crypto.randomUUID();
  const device = parseDeviceInfo(req.headers['user-agent'], req.ip);
  const token = signAccessToken(String(user._id), sessionId);

  const updateOps: Record<string, unknown> = {
    $set: { isOnline: true },
    $push: {
      refreshTokens: token,
      sessions: { $each: [{ sessionId, ...device, lastActiveAt: new Date() }], $slice: -10 },
    },
  };
  if (parsed.data.rememberDevice && parsed.data.trustedDeviceId) {
    (updateOps.$push as Record<string, unknown>)['twoFactor.trustedDevices'] = {
      deviceId: parsed.data.trustedDeviceId,
      name: device.deviceName,
      addedAt: new Date(),
    };
  }

  await UserModel.updateOne({ _id: user._id }, updateOps);
  res.json({ token, user: serializeUser(user.toObject()) });
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const user = await UserModel.findById(req.userId).lean();
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: serializeUser(user as unknown as Record<string, unknown>) });
});

authRouter.post('/forgot-password/lookup', authLimiter, async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim().toLowerCase() : '';
  if (!query) {
    res.status(400).json({ error: 'Enter your registered email address or phone number' });
    return;
  }

  const users = await UserModel.find({
    $or: [
      { email: query },
      { 'emails.value': query },
      { 'settings.account.phone': query },
      { 'phones.value': query },
      { username: query.replace(/^@/, '') },
    ],
  })
    .select('username fullName avatarUrl email')
    .limit(5)
    .lean();

  if (users.length === 0) {
    res.status(404).json({ error: 'No Swaya account found matching that email or phone number' });
    return;
  }

  res.json({
    accounts: users.map((u) => ({
      id: String(u._id),
      username: u.username,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
      maskedEmail: maskContact(String(u.email)),
    })),
  });
});

authRouter.post('/forgot-password/send-link', authLimiter, async (req, res) => {
  const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
  const user = userId
    ? await UserModel.findById(userId).select('email username').lean<{ _id: unknown; email: string; username: string }>()
    : null;
  if (!user) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  const resetToken = crypto.randomBytes(24).toString('hex');
  await setEphemeralCode(`pwreset:${resetToken}`, String(user._id), 900);

  const resetUrl = `/reset-password?token=${resetToken}`;
  console.log(`[SWAYA Password Reset Link] user=${user.username} email=${user.email} -> ${resetUrl}`);

  res.json({
    ok: true,
    maskedEmail: maskContact(user.email),
    ...(process.env.NODE_ENV !== 'production' ? { devResetToken: resetToken } : {}),
  });
});

authRouter.post('/forgot-password/reset', authLimiter, async (req, res) => {
  const schema = z.object({
    token: z.string().min(10),
    newPassword: z.string().min(6, 'Password must be at least 6 characters').max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid reset token and a 6+ character password' });
    return;
  }

  const userId = await getEphemeralCode(`pwreset:${parsed.data.token}`);
  if (!userId) {
    res.status(400).json({ error: 'Reset link is invalid or has expired' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
  await UserModel.updateOne(
    { _id: userId },
    {
      $set: {
        passwordHash,
        passwordUpdatedAt: new Date(),
        sessions: [],
        refreshTokens: [],
      },
    }
  );
  await deleteEphemeralCode(`pwreset:${parsed.data.token}`);

  res.json({ ok: true });
});

authRouter.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  const token = req.headers.authorization?.slice(7);
  if (req.userId) {
    const update: Record<string, unknown> = { $set: { isOnline: false } };
    const pull: Record<string, unknown> = {};
    if (token) pull.refreshTokens = token;
    if (req.sessionId) pull.sessions = { sessionId: req.sessionId };
    if (Object.keys(pull).length > 0) update.$pull = pull;
    await UserModel.updateOne({ _id: req.userId }, update);
  }
  res.json({ ok: true });
});
