import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ConversationModel } from '../../models/Conversation.js';
import { MessageModel } from '../../models/Message.js';
import { requireAuth, type AuthRequest } from '../../middleware/auth.js';
import { enqueueNotification } from '../../workers/queues.js';
import { writeLimiter } from '../../middleware/rateLimit.js';
import { emitNewMessage } from '../../realtime/socket.js';
import { formatRelativeTime } from '../../utils/formatPost.js';

export const chatRouter = Router();

const sendMessageSchema = z.object({
  text: z.string().min(1).max(2000),
  mediaUrl: z.string().optional(),
  sharedPostId: z.string().optional(),
});

chatRouter.get('/', requireAuth, async (req: AuthRequest, res) => {
  const userId = req.userId!;
  const convos = await ConversationModel.find({ participants: userId })
    .sort({ updatedAt: -1 })
    .populate('participants', 'username fullName avatarUrl isVerified isOnline')
    .lean();

  const threads = await Promise.all(
    convos.map(async (c) => {
      const participants = (c.participants ?? []) as unknown as Array<Record<string, unknown>>;
      const other = participants.find((p) => String(p._id) !== userId) ?? participants[0] ?? {};
      const unreadCount = await MessageModel.countDocuments({
        conversationId: c._id,
        senderId: { $ne: userId },
        readBy: { $ne: userId },
      });

      return {
        id: String(c._id),
        participant: {
          id: String(other._id ?? ''),
          username: other.username ?? 'user',
          fullName: other.fullName ?? 'SWAYA User',
          avatarUrl: other.avatarUrl ?? '',
          isVerified: Boolean(other.isVerified),
          isFollowing: false,
          isOnline: Boolean(other.isOnline),
        },
        lastMessage: c.lastMessage ?? '',
        updatedAt: formatRelativeTime(c.updatedAt as Date),
        unreadCount,
        messages: [],
      };
    })
  );

  res.json({ conversations: threads });
});

chatRouter.get('/:id/messages', requireAuth, async (req: AuthRequest, res) => {
  const conversationId = String(req.params.id);
  if (!mongoose.isValidObjectId(conversationId)) {
    res.status(400).json({ error: 'Invalid conversation ID' });
    return;
  }

  const convo = await ConversationModel.findById(conversationId)
    .select('participants')
    .lean<{ participants?: unknown[] }>();
  if (!convo) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const isParticipant = (convo.participants ?? []).some((p: unknown) => String(p) === req.userId!);
  if (!isParticipant) {
    res.status(403).json({ error: 'Forbidden: not a participant in this conversation' });
    return;
  }

  const limit = Math.min(Number(req.query.limit ?? 50), 100);
  const messages = await MessageModel.find({ conversationId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  // Mark fetched messages as read by current user
  await MessageModel.updateMany(
    { conversationId, senderId: { $ne: req.userId! }, readBy: { $ne: req.userId! } },
    { $addToSet: { readBy: req.userId! } }
  );

  res.json({
    messages: messages.reverse().map((m) => ({
      id: String(m._id),
      threadId: String(m.conversationId),
      senderId: String(m.senderId),
      text: m.text,
      mediaUrl: m.mediaUrl ?? undefined,
      createdAt: formatRelativeTime(m.createdAt as Date),
      status: Array.isArray(m.readBy) && m.readBy.length > 1 ? 'read' : 'delivered',
    })),
  });
});

chatRouter.post('/:id/messages', requireAuth, writeLimiter, async (req: AuthRequest, res) => {
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const conversationId = String(req.params.id);
  const senderId = req.userId!;
  const convo = await ConversationModel.findById(conversationId);
  if (!convo) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const isParticipant = convo.participants.some((p: unknown) => String(p) === senderId);
  if (!isParticipant) {
    res.status(403).json({ error: 'Forbidden: not a participant in this conversation' });
    return;
  }

  const created = await MessageModel.create({
    conversationId: convo._id,
    senderId,
    text: parsed.data.text,
    mediaUrl: parsed.data.mediaUrl,
    sharedPostId: parsed.data.sharedPostId,
    readBy: [senderId],
  });

  convo.lastMessage = parsed.data.text;
  convo.lastSenderId = new mongoose.Types.ObjectId(senderId);
  await convo.save();

  const recipientId = convo.participants.find((p: unknown) => String(p) !== senderId);
  if (recipientId) {
    void enqueueNotification({
      recipientId: String(recipientId),
      actorId: senderId,
      type: 'dm',
      entityId: String(convo._id),
      message: `sent you a message: "${parsed.data.text.slice(0, 50)}"`,
    });
  }

  const formatted = {
    id: String(created._id),
    threadId: conversationId,
    senderId,
    text: created.text,
    createdAt: 'Just now',
    status: 'sent' as const,
  };

  emitNewMessage(
    conversationId,
    formatted,
    convo.participants.map((p: unknown) => String(p))
  );
  res.status(201).json({ message: formatted });
});
