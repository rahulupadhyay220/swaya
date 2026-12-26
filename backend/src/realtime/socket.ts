import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { env } from '../config/env.js';
import { getRedis } from '../config/redis.js';

let ioInstance: SocketIOServer | null = null;
const onlineUsers = new Set<string>(['u-2', 'u-3', 'u-5']);

export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  const redis = getRedis();
  if (redis) {
    const subClient = redis.duplicate();
    io.adapter(createAdapter(redis, subClient));
    console.log('[Socket.IO] Redis Pub/Sub adapter enabled.');
  }

  io.on('connection', (socket) => {
    const userId = typeof socket.handshake.auth?.userId === 'string' ? socket.handshake.auth.userId : null;
    if (userId) {
      onlineUsers.add(userId);
      io.emit('presence:update', Array.from(onlineUsers));
    } else {
      socket.emit('presence:update', Array.from(onlineUsers));
    }

    socket.on('dm:typing', (payload: { threadId: string; isTyping: boolean }) => {
      socket.broadcast.emit('dm:typing', payload);
    });

    socket.on('disconnect', () => {
      if (userId) {
        onlineUsers.delete(userId);
        io.emit('presence:update', Array.from(onlineUsers));
      }
    });
  });

  ioInstance = io;
  return io;
}

export function emitNewMessage(threadId: string, message: unknown): void {
  ioInstance?.emit('dm:message', { threadId, message });
}
