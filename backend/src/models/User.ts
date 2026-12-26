import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const UserSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, lowercase: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, required: true, trim: true },
    bio: { type: String, default: '' },
    website: { type: String, default: '' },
    pronouns: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    coverUrl: { type: String, default: '' },
    isVerified: { type: Boolean, default: false },
    isPrivate: { type: Boolean, default: false },
    isOnline: { type: Boolean, default: false },
    followersCount: { type: Number, default: 0 },
    followingCount: { type: Number, default: 0 },
    postsCount: { type: Number, default: 0 },
    passwordUpdatedAt: { type: Date, default: () => new Date() },
    savedCollections: {
      type: [
        {
          name: { type: String, required: true, trim: true },
          postIds: { type: [Schema.Types.ObjectId], ref: 'Post', default: [] },
          createdAt: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
    },
    refreshTokens: { type: [String], default: [], select: false },
    emails: {
      type: [
        {
          value: { type: String, lowercase: true, trim: true, required: true },
          isPrimary: { type: Boolean, default: false },
          isVerified: { type: Boolean, default: false },
          verifiedAt: { type: Date },
        },
      ],
      default: [],
    },
    phones: {
      type: [
        {
          value: { type: String, trim: true, required: true },
          isPrimary: { type: Boolean, default: false },
          isVerified: { type: Boolean, default: false },
          verifiedAt: { type: Date },
        },
      ],
      default: [],
    },
    twoFactor: {
      enabled: { type: Boolean, default: false },
      method: { type: String, enum: ['otp_email', 'otp_sms', 'auth_app'], default: 'otp_email' },
      totpSecret: { type: String, select: false },
      backupCodes: { type: [String], default: [], select: false },
      trustedDevices: {
        type: [
          {
            deviceId: { type: String, required: true },
            name: { type: String, required: true },
            addedAt: { type: Date, default: () => new Date() },
          },
        ],
        default: [],
      },
    },
    sessions: {
      type: [
        {
          sessionId: { type: String, required: true },
          deviceName: { type: String, required: true },
          platform: { type: String, default: 'Web' },
          location: { type: String, default: 'Unknown location' },
          ip: { type: String, default: '' },
          lastActiveAt: { type: Date, default: () => new Date() },
        },
      ],
      default: [],
    },
    storySettings: {
      hiddenFromUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [], index: true },
      closeFriendsUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [], index: true },
      allowMessageReplies: {
        type: String,
        enum: ['followers', 'mutuals', 'off'],
        default: 'mutuals',
      },
      allowComments: {
        type: String,
        enum: ['everyone', 'followers', 'mutuals', 'off'],
        default: 'mutuals',
      },
      saveToGallery: { type: Boolean, default: false },
      saveToArchive: { type: Boolean, default: true },
      allowStoryReshare: { type: Boolean, default: true },
      allowMessageShare: { type: Boolean, default: true },
    },
    settings: {
      account: {
        phone: { type: String, trim: true, default: '' },
        dateOfBirth: { type: Date },
        crossProfileEnabled: { type: Boolean, default: false },
        twoFactorEnabled: { type: Boolean, default: false },
      },
      notifications: {
        pauseAll: { type: Boolean, default: false },
        likes: { type: Boolean, default: true },
        comments: { type: Boolean, default: true },
        commentLikes: { type: Boolean, default: true },
        follows: { type: Boolean, default: true },
        followRequests: { type: Boolean, default: true },
        messages: { type: Boolean, default: true },
        storyReplies: { type: Boolean, default: true },
        mentions: { type: Boolean, default: true },
        tags: { type: Boolean, default: true },
        emailUpdates: { type: Boolean, default: false },
      },
      privacy: {
        isPrivate: { type: Boolean, default: false },
        blockedUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [], index: true },
        restrictedUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [], index: true },
        closeFriendsUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [], index: true },
        liveEnabled: { type: Boolean, default: true },
        shareLocationHistory: { type: Boolean, default: false },
      },
      interactions: {
        messageRequestsFrom: { type: String, enum: ['everyone', 'followers', 'off'], default: 'everyone' },
        groupChatAddFrom: { type: String, enum: ['everyone', 'followers'], default: 'everyone' },
        allowTagsFrom: { type: String, enum: ['everyone', 'following', 'no_one'], default: 'everyone' },
        manuallyApproveTags: { type: Boolean, default: false },
        allowMentionsFrom: { type: String, enum: ['everyone', 'following', 'no_one'], default: 'everyone' },
        allowCommentsFrom: { type: String, enum: ['everyone', 'following', 'followers', 'mutuals'], default: 'everyone' },
        blockedCommentUserIds: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
        allowPostReshare: { type: Boolean, default: true },
        allowReelDownload: { type: Boolean, default: true },
        hideOffensiveComments: { type: Boolean, default: true },
        hideOffensiveMessages: { type: Boolean, default: true },
        customHiddenWords: { type: [String], default: [] },
      },
    },
  },
  { timestamps: true }
);

UserSchema.index({ username: 'text', fullName: 'text' });

export type UserDoc = InferSchemaType<typeof UserSchema> & { _id: mongoose.Types.ObjectId };
export const UserModel = mongoose.models.User ?? mongoose.model('User', UserSchema);
