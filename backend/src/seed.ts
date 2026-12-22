import 'dotenv/config';
import mongoose from 'mongoose';
import { UserModel } from './models/User.js';
import { PostModel } from './models/Post.js';
import { StoryModel } from './models/Story.js';
import { SEED_POSTS, SEED_STORIES, SEED_USERS } from './data/seedData.js';

export async function seedDatabaseIfEmpty(): Promise<void> {
  const userCount = await UserModel.countDocuments();
  if (userCount === 0) {
    await UserModel.insertMany(SEED_USERS);
  }
  const postCount = await PostModel.countDocuments();
  if (postCount === 0) {
    await PostModel.insertMany(SEED_POSTS);
  }
  const storyCount = await StoryModel.countDocuments();
  if (storyCount === 0) {
    await StoryModel.insertMany(SEED_STORIES);
  }
}

async function runCliSeed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is required to run the seed script.');
    process.exit(1);
  }
  await mongoose.connect(uri);
  await UserModel.deleteMany({});
  await PostModel.deleteMany({});
  await StoryModel.deleteMany({});
  await UserModel.insertMany(SEED_USERS);
  await PostModel.insertMany(SEED_POSTS);
  await StoryModel.insertMany(SEED_STORIES);
  console.log('Seeded MongoDB with SWAYA demo data.');
  await mongoose.disconnect();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void runCliSeed();
}
