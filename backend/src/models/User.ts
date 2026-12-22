import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    username: { type: String, required: true, unique: true },
    fullName: { type: String, required: true },
    avatarUrl: { type: String, required: true },
    isVerified: { type: Boolean, default: false },
    isFollowing: { type: Boolean, default: false },
    isOnline: { type: Boolean, default: false },
    bio: { type: String },
    followersCount: { type: Number, default: 0 },
    followingCount: { type: Number, default: 0 },
    postsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const UserModel = mongoose.models.User ?? mongoose.model('User', UserSchema);
