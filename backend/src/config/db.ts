import mongoose from 'mongoose';
import { env } from './env.js';

export const isMongoReady = () => mongoose.connection.readyState === 1;

export async function connectMongo(): Promise<boolean> {
  if (!env.mongoUri) {
    console.log('[DB] MONGODB_URI not set — running with in-memory fallback.');
    return false;
  }
  try {
    await mongoose.connect(env.mongoUri);
    console.log('[DB] Connected to MongoDB.');
    return true;
  } catch (err) {
    console.warn('[DB] MongoDB connection failed, using in-memory fallback:', err);
    return false;
  }
}
