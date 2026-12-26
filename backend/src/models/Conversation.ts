import mongoose, { Schema } from 'mongoose';

const ConversationSchema = new Schema(
  {
    participants: { type: [Schema.Types.ObjectId], ref: 'User', required: true, index: true },
    lastMessage: { type: String, default: '' },
    lastSenderId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

ConversationSchema.index({ participants: 1, updatedAt: -1 });

export const ConversationModel =
  mongoose.models.Conversation ?? mongoose.model('Conversation', ConversationSchema);
