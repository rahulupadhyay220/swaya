import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import jwt from 'jsonwebtoken';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { env } from './config/env.js';
import { connectMongo, closeMongo, isMongoReady } from './config/db.js';
import { connectRedis, closeRedis } from './config/redis.js';
import { closeWorkers, initWorkers } from './workers/queues.js';
import { initSocketIO } from './realtime/socket.js';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { mediaRouter } from './modules/media/media.routes.js';
import { postsRouter } from './modules/posts/posts.routes.js';
import { storiesRouter } from './modules/stories/stories.routes.js';
import { chatRouter } from './modules/chat/chat.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { searchRouter } from './modules/search/search.routes.js';
import { settingsRouter } from './modules/settings/settings.routes.js';
import { accountRouter } from './modules/account/account.routes.js';

async function bootstrap() {
  await connectMongo();
  const redis = await connectRedis();
  initWorkers();

  const app = express();
  const httpServer = http.createServer(app);
  initSocketIO(httpServer);

  const apolloServer = new ApolloServer({ typeDefs, resolvers });
  await apolloServer.start();

  const allowedOrigins = env.corsOrigin.split(',').map((s) => s.trim());
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(compression());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: isMongoReady() ? 'mongodb' : 'disconnected',
      redis: redis ? 'connected' : 'in-process',
      timestamp: new Date().toISOString(),
    });
  });

  // Modular REST APIs (Real MongoDB queries)
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/media', mediaRouter);
  app.use('/api/feed', postsRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/reels', (req, res, next) => {
    req.query.type = 'reel';
    postsRouter(req, res, next);
  });
  app.use('/api/stories', storiesRouter);
  app.use('/api/conversations', chatRouter);
  app.use('/api/chat/threads', chatRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/account', accountRouter);
  app.use('/api', searchRouter);

  // GraphQL endpoint for Apollo Client (verifies Bearer JWT in context)
  app.use(
    '/graphql',
    expressMiddleware(apolloServer, {
      context: async ({ req }) => {
        const header = req.headers.authorization;
        if (header?.startsWith('Bearer ')) {
          try {
            const payload = jwt.verify(header.slice(7), env.jwtSecret) as { sub?: string };
            if (payload.sub) return { userId: payload.sub };
          } catch {
            // invalid or expired token
          }
        }
        return { userId: undefined };
      },
    })
  );

  httpServer.listen(env.port, () => {
    console.log(`[SWAYA Backend] API ready at http://localhost:${env.port}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[SWAYA Backend] Received ${signal}, shutting down gracefully...`);
    httpServer.close();
    await Promise.allSettled([closeWorkers(), closeRedis(), closeMongo()]);
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
