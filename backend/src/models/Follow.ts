import mongoose, { Schema } from 'mongoose';

const FollowSchema = new Schema(
  {
    followerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    followingId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ['accepted', 'pending'], default: 'accepted' },
    isFlagged: { type: Boolean, default: false },
  },
  { timestamps: true }
);

FollowSchema.index({ followerId: 1, followingId: 1 }, { unique: true });

export const FollowModel = mongoose.models.Follow ?? mongoose.model('Follow', FollowSchema);
