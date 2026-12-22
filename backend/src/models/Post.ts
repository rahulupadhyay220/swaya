import mongoose, { Schema } from 'mongoose';

const MediaSchema = new Schema(
  {
    id: { type: String, required: true },
    type: { type: String, enum: ['image', 'video'], required: true },
    url: { type: String, required: true },
    avifUrl: { type: String },
    webpUrl: { type: String },
    lqip: { type: String },
    hlsUrl: { type: String },
    posterUrl: { type: String },
    aspectRatio: { type: Number, default: 1 },
    alt: { type: String, default: '' },
  },
  { _id: false }
);

const CommentSchema = new Schema(
  {
    id: { type: String, required: true },
    postId: { type: String, required: true },
    authorId: { type: String, required: true },
    text: { type: String, required: true },
    createdAt: { type: String, required: true },
    likesCount: { type: Number, default: 0 },
    isLiked: { type: Boolean, default: false },
  },
  { _id: false }
);

const PostSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    authorId: { type: String, required: true, index: true },
    location: { type: String },
    audioTrack: { type: String },
    media: { type: [MediaSchema], default: [] },
    caption: { type: String, default: '' },
    likesCount: { type: Number, default: 0 },
    commentsCount: { type: Number, default: 0 },
    isLiked: { type: Boolean, default: false },
    isSaved: { type: Boolean, default: false },
    createdAt: { type: String, required: true },
    previewComments: { type: [CommentSchema], default: [] },
  },
  { timestamps: true }
);

export const PostModel = mongoose.models.Post ?? mongoose.model('Post', PostSchema);
