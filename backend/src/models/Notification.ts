import mongoose, { Schema } from 'mongoose';

const NotificationSchema = new Schema(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    count: { type: Number, default: 1 },
    type: {
      type: String,
      enum: ['like', 'comment', 'follow', 'mention', 'dm'],
      required: true,
    },
    entityId: { type: Schema.Types.ObjectId },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

NotificationSchema.index({ recipientId: 1, createdAt: -1 });

export const NotificationModel =
  mongoose.models.Notification ?? mongoose.model('Notification', NotificationSchema);
