import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@apollo/server/express4';
import { Server as SocketIOServer } from 'socket.io';
import { typeDefs } from './graphql/typeDefs.js';
import { resolvers } from './graphql/resolvers.js';
import { seedDatabaseIfEmpty } from './seed.js';

const PORT = Number(process.env.PORT ?? 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
const MONGODB_URI = process.env.MONGODB_URI;

async function bootstrap() {
  if (MONGODB_URI) {
    try {
      await mongoose.connect(MONGODB_URI);
      await seedDatabaseIfEmpty();
      console.log('[SWAYA Backend] Connected to MongoDB.');
    } catch (err) {
      console.warn('[SWAYA Backend] MongoDB connection failed, using in-memory store:', err);
    }
  } else {
    console.log('[SWAYA Backend] Running with in-memory demo store (set MONGODB_URI to persist).');
  }

  const app = express();
  const httpServer = http.createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: CORS_ORIGIN,
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', (socket) => {
    socket.emit('presence:update', ['u-2', 'u-3', 'u-5']);

    socket.on('dm:typing', (payload: { threadId: string; isTyping: boolean }) => {
      socket.broadcast.emit('dm:typing', payload);
    });
  });

  const apolloServer = new ApolloServer({
    typeDefs,
    resolvers,
  });
  await apolloServer.start();

  app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '10mb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'mongodb' : 'in-memory',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/graphql', expressMiddleware(apolloServer));

  httpServer.listen(PORT, () => {
    console.log(`[SWAYA Backend] Server ready at http://localhost:${PORT}/graphql`);
  });
}

void bootstrap();
