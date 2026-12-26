import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';

let ioInstance: SocketIOServer | null = null;
const onlineUsers = new Set<string>();

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.corsOrigin.split(',').map((s) => s.trim());
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  const redis = getRedis();
  if (redis) {
    const subClient = redis.duplicate();
    io.adapter(createAdapter(redis, subClient));
    console.log('[Socket.IO] Redis Pub/Sub adapter enabled.');
  }

  io.use((socket, next) => {
    const rawToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : socket.handshake.headers.authorization?.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7)
          : '';
    if (!rawToken) {
      next(new Error('Authentication required'));
      return;
    }
    try {
      const payload = jwt.verify(rawToken, env.jwtSecret) as { sub?: string };
      if (!payload.sub) {
        next(new Error('Invalid token'));
        return;
      }
      socket.data.userId = payload.sub;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = String(socket.data.userId);
    socket.join(`user:${userId}`);
    onlineUsers.add(userId);
    io.emit('presence:update', Array.from(onlineUsers));

    socket.on('dm:typing', (payload: { threadId: string; isTyping: boolean; recipientId?: string }) => {
      if (payload.recipientId) {
        io.to(`user:${payload.recipientId}`).emit('dm:typing', {
          threadId: payload.threadId,
          isTyping: payload.isTyping,
        });
      }
    });

    socket.on('disconnect', () => {
      onlineUsers.delete(userId);
      io.emit('presence:update', Array.from(onlineUsers));
    });
  });

  ioInstance = io;
  return io;
}

export function emitNewMessage(threadId: string, message: unknown, participantIds?: string[]): void {
  if (!ioInstance) return;
  if (participantIds && participantIds.length > 0) {
    for (const pid of participantIds) {
      ioInstance.to(`user:${pid}`).emit('dm:message', { threadId, message });
    }
    return;
  }
  ioInstance.to(`thread:${threadId}`).emit('dm:message', { threadId, message });
}

export function emitNotificationUpdate(recipientId: string, unreadCount: number): void {
  ioInstance?.to(`user:${recipientId}`).emit('badge:notifications', unreadCount);
  ioInstance?.to(`user:${recipientId}`).emit('notification:new', { recipientId, unreadCount });
}

export function emitPostViewUpdate(postId: string, viewsCount: number): void {
  ioInstance?.emit('reel:view', { postId, viewsCount });
}

export function emitStoryViewUpdate(storyId: string, viewersCount: number): void {
  ioInstance?.emit('story:view', { storyId, viewersCount });
}
