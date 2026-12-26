import mongoose, { Schema } from 'mongoose';

const LikeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: {
      type: String,
      enum: ['post', 'reel', 'comment', 'story'],
      default: 'post',
      required: true,
    },
    targetId: { type: Schema.Types.ObjectId, required: true, index: true },
  },
  { timestamps: true }
);

LikeSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });

export const LikeModel = mongoose.models.Like ?? mongoose.model('Like', LikeSchema);
