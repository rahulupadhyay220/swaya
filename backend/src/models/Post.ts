import mongoose, { Schema } from 'mongoose';

const MediaItemSchema = new Schema(
  {
    type: { type: String, enum: ['image', 'video'], required: true },
    url: { type: String, required: true },
    thumbnailUrl: { type: String },
    hlsUrl: { type: String },
    aspectRatio: { type: Number, default: 4 / 5 },
    alt: { type: String, default: '' },
  },
  { _id: false }
);

const PostSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['post', 'reel'], default: 'post', index: true },
    media: { type: [MediaItemSchema], default: [] },
    videoUrl: { type: String },
    thumbnailUrl: { type: String },
    caption: { type: String, default: '' },
    hashtags: { type: [String], default: [], index: true },
    mentions: { type: [String], default: [] },
    location: { type: String },
    audioTrack: { type: String },
    likesCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
    viewsCount: { type: Number, default: 0 },
    savedBy: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    hideLikeCount: { type: Boolean, default: false },
    commentsDisabled: { type: Boolean, default: false },
    allowReuse: { type: Boolean, default: true },
    isArchived: { type: Boolean, default: false },
  },
  { timestamps: true }
);

PostSchema.index({ authorId: 1, createdAt: -1 });
PostSchema.index({ type: 1, createdAt: -1 });
PostSchema.index({ caption: 'text', hashtags: 'text', location: 'text' });

export const PostModel = mongoose.models.Post ?? mongoose.model('Post', PostSchema);
