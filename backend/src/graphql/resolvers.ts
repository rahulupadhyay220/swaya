import mongoose from 'mongoose';
import {
  SEED_POSTS,
  SEED_STORIES,
  SEED_USERS,
  type CommentRecord,
  type PostRecord,
  type StoryRecord,
  type UserRecord,
} from '../data/seedData.js';
import { UserModel } from '../models/User.js';
import { PostModel } from '../models/Post.js';
import { StoryModel } from '../models/Story.js';

// In-memory fallback store when MongoDB is not connected
let memoryUsers: UserRecord[] = structuredClone(SEED_USERS);
let memoryPosts: PostRecord[] = structuredClone(SEED_POSTS);
const memoryStories: StoryRecord[] = structuredClone(SEED_STORIES);

const isMongoConnected = () => mongoose.connection.readyState === 1;

async function findUserById(userId: string): Promise<UserRecord> {
  if (isMongoConnected()) {
    const doc = await UserModel.findOne({ id: userId }).lean<UserRecord>();
    if (doc) return doc;
  }
  return memoryUsers.find((u) => u.id === userId) ?? memoryUsers[0];
}

export const resolvers = {
  Query: {
    feed: async (_: unknown, args: { offset?: number; limit?: number }) => {
      const offset = args.offset ?? 0;
      const limit = args.limit ?? 10;
      if (isMongoConnected()) {
        return PostModel.find().sort({ _id: -1 }).skip(offset).limit(limit).lean();
      }
      return memoryPosts.slice(offset, offset + limit);
    },

    stories: async () => {
      if (isMongoConnected()) {
        return StoryModel.find().lean();
      }
      return memoryStories;
    },

    suggestedUsers: async () => {
      if (isMongoConnected()) {
        return UserModel.find({ id: { $ne: 'u-1' } }).lean();
      }
      return memoryUsers.filter((u) => u.id !== 'u-1');
    },
  },

  Mutation: {
    likePost: async (_: unknown, { postId }: { postId: string }) => {
      if (isMongoConnected()) {
        const post = await PostModel.findOne({ id: postId });
        if (!post) throw new Error('Post not found');
        post.isLiked = !post.isLiked;
        post.likesCount = Math.max(0, post.likesCount + (post.isLiked ? 1 : -1));
        await post.save();
        return post.toObject();
      }
      const post = memoryPosts.find((p) => p.id === postId);
      if (!post) throw new Error('Post not found');
      post.isLiked = !post.isLiked;
      post.likesCount = Math.max(0, post.likesCount + (post.isLiked ? 1 : -1));
      return post;
    },

    savePost: async (_: unknown, { postId }: { postId: string }) => {
      if (isMongoConnected()) {
        const post = await PostModel.findOne({ id: postId });
        if (!post) throw new Error('Post not found');
        post.isSaved = !post.isSaved;
        await post.save();
        return post.toObject();
      }
      const post = memoryPosts.find((p) => p.id === postId);
      if (!post) throw new Error('Post not found');
      post.isSaved = !post.isSaved;
      return post;
    },

    followUser: async (_: unknown, { userId }: { userId: string }) => {
      if (isMongoConnected()) {
        const user = await UserModel.findOne({ id: userId });
        if (!user) throw new Error('User not found');
        user.isFollowing = !user.isFollowing;
        await user.save();
        return user.toObject();
      }
      const user = memoryUsers.find((u) => u.id === userId);
      if (!user) throw new Error('User not found');
      user.isFollowing = !user.isFollowing;
      return user;
    },

    addComment: async (_: unknown, { postId, text }: { postId: string; text: string }) => {
      const comment: CommentRecord = {
        id: `c-${Date.now()}`,
        postId,
        authorId: 'u-1',
        text,
        createdAt: 'Just now',
        likesCount: 0,
        isLiked: false,
      };
      if (isMongoConnected()) {
        const post = await PostModel.findOne({ id: postId });
        if (!post) throw new Error('Post not found');
        post.previewComments.push(comment);
        post.commentsCount += 1;
        await post.save();
        return comment;
      }
      const post = memoryPosts.find((p) => p.id === postId);
      if (!post) throw new Error('Post not found');
      post.previewComments.push(comment);
      post.commentsCount += 1;
      return comment;
    },

    createPost: async (
      _: unknown,
      args: { caption: string; mediaUrl: string; aspectRatio?: number; location?: string }
    ) => {
      const newPost: PostRecord = {
        id: `p-${Date.now()}`,
        authorId: 'u-1',
        location: args.location ?? 'San Francisco, CA',
        media: [
          {
            id: `m-${Date.now()}`,
            type: 'image',
            url: args.mediaUrl,
            aspectRatio: args.aspectRatio ?? 1,
            alt: args.caption || 'New SWAYA post',
          },
        ],
        caption: args.caption,
        likesCount: 0,
        commentsCount: 0,
        isLiked: false,
        isSaved: false,
        createdAt: 'Just now',
        previewComments: [],
      };
      if (isMongoConnected()) {
        const created = await PostModel.create(newPost);
        return created.toObject();
      }
      memoryPosts = [newPost, ...memoryPosts];
      return newPost;
    },
  },

  Post: {
    author: (post: PostRecord) => findUserById(post.authorId),
  },

  Comment: {
    author: (comment: CommentRecord) => findUserById(comment.authorId),
  },

  Story: {
    user: (story: StoryRecord) => findUserById(story.userId),
  },
};
