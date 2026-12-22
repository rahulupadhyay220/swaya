import mongoose, { Schema } from 'mongoose';

const StorySlideSchema = new Schema(
  {
    id: { type: String, required: true },
    mediaUrl: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    durationMs: { type: Number, default: 4500 },
    createdAt: { type: String, required: true },
  },
  { _id: false }
);

const StorySchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true },
    hasUnseen: { type: Boolean, default: true },
    slides: { type: [StorySlideSchema], default: [] },
  },
  { timestamps: true }
);

export const StoryModel = mongoose.models.Story ?? mongoose.model('Story', StorySchema);
