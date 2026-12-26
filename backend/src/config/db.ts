import mongoose from 'mongoose';
import { env } from './env.js';

export const isMongoReady = () => mongoose.connection.readyState === 1;

export async function connectMongo(): Promise<void> {
  if (!env.mongoUri || env.mongoUri.includes('<db_password>')) {
    throw new Error(
      '[DB] MONGODB_URI is missing or still contains <db_password>. Set your real MongoDB Atlas password in backend/.env.'
    );
  }
  await mongoose.connect(env.mongoUri, {
    dbName: env.mongoDbName,
    maxPoolSize: env.mongoMaxPoolSize,
  });
  console.log(`[DB] Connected to MongoDB (${env.mongoDbName}, maxPoolSize=${env.mongoMaxPoolSize}).`);
}

export async function closeMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}
