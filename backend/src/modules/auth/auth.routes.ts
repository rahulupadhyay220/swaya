import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { UserModel } from '../../models/User.js';
import { authLimiter } from '../../middleware/rateLimit.js';
import { requireAuth, signAccessToken, type AuthRequest } from '../../middleware/auth.js';

export const authRouter = Router();

const INSTAGRAM_USERNAME_REGEX = /^(?!.*\.\.)(?!\.)[a-zA-Z0-9._]{3,30}(?<!\.)$/;

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must be at most 30 characters')
    .regex(
      INSTAGRAM_USERNAME_REGEX,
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
  const created = await UserModel.create({
    username,
    email,
    passwordHash,
    fullName,
    avatarUrl: `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(username)}`,
    isOnline: true,
  });

  const token = signAccessToken(String(created._id));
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
    $or: [{ email: rawIdentifier }, { username: rawIdentifier }],
  }).select('+passwordHash');
  if (!user || !user.passwordHash) {
    res.status(401).json({ error: 'Invalid username/email or password' });
    return;
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Invalid username/email or password' });
    return;
  }

  const token = signAccessToken(String(user._id));
  await UserModel.updateOne({ _id: user._id }, { $set: { isOnline: true }, $push: { refreshTokens: token } });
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

authRouter.post('/logout', requireAuth, async (req: AuthRequest, res) => {
  const token = req.headers.authorization?.slice(7);
  if (token && req.userId) {
    await UserModel.updateOne(
      { _id: req.userId },
      { $pull: { refreshTokens: token }, $set: { isOnline: false } }
    );
  }
  res.json({ ok: true });
});
