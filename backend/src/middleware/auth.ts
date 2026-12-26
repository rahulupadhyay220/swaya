import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';

export interface AuthRequest extends Request {
  userId?: string;
  sessionId?: string;
}

export function signAccessToken(userId: string, sessionId?: string): string {
  return jwt.sign({ sub: userId, sid: sessionId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid authorization token' });
    return;
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { sub?: string; sid?: string };
    if (!payload.sub) {
      res.status(401).json({ error: 'Invalid token payload' });
      return;
    }
    if (payload.sid) {
      const redis = getRedis();
      if (redis) {
        const revoked = await redis.get(`revoked:session:${payload.sid}`).catch(() => null);
        if (revoked) {
          res.status(401).json({ error: 'Session has been logged out' });
          return;
        }
      }
    }
    req.userId = payload.sub;
    req.sessionId = payload.sid;
    next();
  } catch {
    res.status(401).json({ error: 'Expired or invalid token' });
  }
}

export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), env.jwtSecret) as { sub?: string; sid?: string };
      req.userId = payload.sub;
      req.sessionId = payload.sid;
    } catch {
      // ignore invalid optional token
    }
  }
  next();
}
