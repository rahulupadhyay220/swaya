import mongoose, { Schema } from 'mongoose';

const CommentSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, ref: 'Post', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true },
    parentCommentId: { type: Schema.Types.ObjectId, ref: 'Comment', default: null },
    likesCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

CommentSchema.index({ postId: 1, createdAt: -1 });

export const CommentModel = mongoose.models.Comment ?? mongoose.model('Comment', CommentSchema);
