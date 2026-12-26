import mongoose, { Schema } from 'mongoose';

const StorySchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    mediaUrl: { type: String, required: true },
    mediaType: { type: String, enum: ['image', 'video'], default: 'image' },
    caption: { type: String, default: '' },
    viewers: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    isArchived: { type: Boolean, default: false, index: true },
    audience: { type: String, enum: ['everyone', 'close_friends'], default: 'everyone' },
    allowComments: { type: Boolean, default: true },
    isAiGenerated: { type: Boolean, default: false },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

// Partial TTL index: only auto-deletes non-archived stories after 24h; archived stories are preserved.
StorySchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { isArchived: false } }
);
StorySchema.index({ authorId: 1, isArchived: 1, expiresAt: -1 });

export const StoryModel = mongoose.models.Story ?? mongoose.model('Story', StorySchema);
