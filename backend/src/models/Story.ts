import mongoose, { Schema } from 'mongoose';

const StorySchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mediaUrl: { type: String, required: true },
    mediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    caption: { type: String, default: '' },
    viewers: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

// 24-hour MongoDB TTL index: automatically purges expired stories
StorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const StoryModel = mongoose.models.Story ?? mongoose.model('Story', StorySchema);
