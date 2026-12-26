import mongoose, { Schema } from 'mongoose';

const SearchHistorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    query: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

SearchHistorySchema.index({ userId: 1, createdAt: -1 });

export const SearchHistoryModel =
  mongoose.models.SearchHistory ?? mongoose.model('SearchHistory', SearchHistorySchema);
