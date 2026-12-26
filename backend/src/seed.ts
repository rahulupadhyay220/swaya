import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectMongo } from './config/db.js';
import { UserModel } from './models/User.js';
import { FollowModel } from './models/Follow.js';
import { PostModel } from './models/Post.js';
import { CommentModel } from './models/Comment.js';
import { LikeModel } from './models/Like.js';
import { StoryModel } from './models/Story.js';
import { ConversationModel } from './models/Conversation.js';
import { MessageModel } from './models/Message.js';
import { NotificationModel } from './models/Notification.js';
import { SearchHistoryModel } from './models/SearchHistory.js';

async function seed() {
  await connectMongo();

  // Clear collections idempotently before seeding
  await Promise.all([
    UserModel.deleteMany({}),
    FollowModel.deleteMany({}),
    PostModel.deleteMany({}),
    CommentModel.deleteMany({}),
    LikeModel.deleteMany({}),
    StoryModel.deleteMany({}),
    ConversationModel.deleteMany({}),
    MessageModel.deleteMany({}),
    NotificationModel.deleteMany({}),
    SearchHistoryModel.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('Swaya@123', 10);

  const users = await UserModel.insertMany([
    {
      username: 'aria.vance',
      email: 'aria@swaya.app',
      passwordHash,
      fullName: 'Aria Vance',
      avatarUrl:
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&q=80',
      bio: 'Visual Systems & Motion • San Francisco\nBuilding clean interfaces at @swaya.studio ✨',
      isVerified: true,
      isOnline: true,
      followersCount: 14820,
      followingCount: 3,
      postsCount: 2,
    },
    {
      username: 'kael.nomad',
      email: 'kael@swaya.app',
      passwordHash,
      fullName: 'Kaelen Mercer',
      avatarUrl:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80',
      bio: 'Architectural photography & analog grain.',
      isVerified: true,
      isOnline: true,
      followersCount: 42100,
      followingCount: 2,
      postsCount: 3,
    },
    {
      username: 'sana.atelier',
      email: 'sana@swaya.app',
      passwordHash,
      fullName: 'Sana Al-Mansoor',
      avatarUrl:
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=240&q=80',
      bio: 'Ceramics, light & minimalist spaces.',
      isVerified: true,
      isOnline: true,
      followersCount: 19400,
      followingCount: 2,
      postsCount: 2,
    },
    {
      username: 'devon.frames',
      email: 'devon@swaya.app',
      passwordHash,
      fullName: 'Devon Brooks',
      avatarUrl:
        'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=80',
      bio: '35mm street frames & late night coffee.',
      isVerified: false,
      isOnline: false,
      followersCount: 6820,
      followingCount: 1,
      postsCount: 2,
    },
    {
      username: 'mira.synth',
      email: 'mira@swaya.app',
      passwordHash,
      fullName: 'Mira Takahashi',
      avatarUrl:
        'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=240&q=80',
      bio: 'Modular synths & Tokyo neon.',
      isVerified: true,
      isOnline: true,
      followersCount: 88300,
      followingCount: 1,
      postsCount: 3,
    },
    {
      username: 'theo.craft',
      email: 'theo@swaya.app',
      passwordHash,
      fullName: 'Theo Lindqvist',
      avatarUrl:
        'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=240&q=80',
      bio: 'Nordic industrial design.',
      isVerified: false,
      isOnline: false,
      followersCount: 12100,
      followingCount: 1,
      postsCount: 2,
    },
  ]);

  const [aria, kael, sana, devon, mira, theo] = users;

  await FollowModel.insertMany([
    { followerId: aria._id, followingId: kael._id, status: 'accepted' },
    { followerId: aria._id, followingId: sana._id, status: 'accepted' },
    { followerId: aria._id, followingId: mira._id, status: 'accepted' },
    { followerId: kael._id, followingId: aria._id, status: 'accepted' },
    { followerId: sana._id, followingId: aria._id, status: 'accepted' },
    { followerId: mira._id, followingId: kael._id, status: 'accepted' },
  ]);

  const posts = await PostModel.insertMany([
    {
      authorId: kael._id,
      type: 'post',
      location: 'Dolomites, Italy',
      media: [
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 4 / 5,
          alt: 'Alpine lake reflecting morning mist',
        },
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 4 / 5,
          alt: 'Foggy mountain ridge at sunrise',
        },
      ],
      caption: 'First light over the ridge before the valley wakes up. #minimalism #dolomites #analogvibes',
      hashtags: ['minimalism', 'dolomites', 'analogvibes'],
      mentions: ['sana.atelier'],
      likesCount: 2841,
      commentsCount: 2,
    },
    {
      authorId: mira._id,
      type: 'reel',
      location: 'Shibuya, Tokyo',
      audioTrack: 'Mira Takahashi • Midnight Signal',
      media: [
        {
          type: 'video',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          thumbnailUrl:
            'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1080&q=80',
          aspectRatio: 16 / 9,
          alt: 'Adaptive HLS live stage synth stream',
        },
      ],
      videoUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      thumbnailUrl:
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1080&q=80',
      caption: 'Testing our adaptive bitrate HLS stream pipeline for live modular sets. #synthwave #tokyo #swayalive',
      hashtags: ['synthwave', 'tokyo', 'swayalive'],
      likesCount: 6412,
      commentsCount: 1,
      viewsCount: 24500,
      savedBy: [aria._id],
    },
    {
      authorId: sana._id,
      type: 'post',
      location: 'Kyoto Studio',
      media: [
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 1,
          alt: 'Warm sunlit minimalist living room',
        },
      ],
      caption: 'Afternoon shadows across raw travertine and oak. #interiordesign #kyoto #architecture',
      hashtags: ['interiordesign', 'kyoto', 'architecture'],
      likesCount: 1930,
      commentsCount: 1,
    },
    {
      authorId: devon._id,
      type: 'post',
      location: 'Brooklyn, NY',
      media: [
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 4 / 5,
          alt: 'Starry night sky over snowy peaks',
        },
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 4 / 5,
          alt: 'Minimalist studio lamp',
        },
      ],
      caption: 'Weekend archive dump. Studio lighting setups and color grading experiments. #photography #colorgrading',
      hashtags: ['photography', 'colorgrading'],
      likesCount: 942,
      commentsCount: 0,
    },
    {
      authorId: aria._id,
      type: 'post',
      location: 'San Francisco, CA',
      media: [
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 4 / 5,
          alt: 'Modern framed art gallery wall',
        },
      ],
      caption: 'New studio wall curated with independent printmakers. #design #swayastudio',
      hashtags: ['design', 'swayastudio'],
      likesCount: 1420,
      commentsCount: 1,
      savedBy: [aria._id],
    },
    {
      authorId: theo._id,
      type: 'post',
      location: 'Stockholm, Sweden',
      media: [
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1080&q=85',
          aspectRatio: 4 / 5,
          alt: 'Nordic minimalist bedroom',
        },
      ],
      caption: 'Soft linen, brushed steel, and quiet mornings. #nordic #industrialdesign',
      hashtags: ['nordic', 'industrialdesign'],
      likesCount: 815,
      commentsCount: 0,
    },
    {
      authorId: kael._id,
      type: 'reel',
      location: 'Reykjavik, Iceland',
      audioTrack: 'Kaelen Mercer • Glacier Wind',
      media: [
        {
          type: 'video',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          thumbnailUrl:
            'https://images.unsplash.com/photo-1476610182048-b716b8518aae?auto=format&fit=crop&w=1080&q=80',
          aspectRatio: 9 / 16,
          alt: 'Iceland waterfall aerial reel',
        },
      ],
      videoUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      thumbnailUrl:
        'https://images.unsplash.com/photo-1476610182048-b716b8518aae?auto=format&fit=crop&w=1080&q=80',
      caption: 'Dawn traverse above the basalt canyons. #iceland #cinema',
      hashtags: ['iceland', 'cinema'],
      likesCount: 4120,
      commentsCount: 0,
      viewsCount: 18200,
    },
    {
      authorId: sana._id,
      type: 'reel',
      location: 'Osaka, Japan',
      audioTrack: 'Sana • Ceramic Wheel',
      media: [
        {
          type: 'video',
          url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
          thumbnailUrl:
            'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1080&q=80',
          aspectRatio: 9 / 16,
          alt: 'Handmade ceramics glaze reel',
        },
      ],
      videoUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
      thumbnailUrl:
        'https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?auto=format&fit=crop&w=1080&q=80',
      caption: 'Kiln opening day—matte ash glazes came out crisp. #ceramics #craft',
      hashtags: ['ceramics', 'craft'],
      likesCount: 2310,
      commentsCount: 0,
      viewsCount: 9400,
    },
  ]);

  await CommentModel.insertMany([
    {
      postId: posts[0]._id,
      authorId: sana._id,
      text: 'The dynamic range in that second frame is unreal!',
      likesCount: 14,
    },
    {
      postId: posts[0]._id,
      authorId: mira._id,
      text: 'Need to visit this trail next autumn.',
      likesCount: 5,
    },
    {
      postId: posts[1]._id,
      authorId: kael._id,
      text: 'Zero buffering on switch—sounds clean!',
      likesCount: 22,
    },
    {
      postId: posts[2]._id,
      authorId: aria._id,
      text: 'Love the warm light across that travertine.',
      likesCount: 9,
    },
    {
      postId: posts[4]._id,
      authorId: theo._id,
      text: 'Super clean curation Aria!',
      likesCount: 7,
    },
  ]);

  await LikeModel.insertMany([
    { userId: aria._id, targetType: 'reel', targetId: posts[1]._id },
    { userId: kael._id, targetType: 'post', targetId: posts[4]._id },
    { userId: sana._id, targetType: 'post', targetId: posts[0]._id },
  ]);

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await StoryModel.insertMany([
    {
      authorId: aria._id,
      mediaUrl: 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=80',
      mediaType: 'image',
      caption: 'Studio morning',
      viewers: [aria._id],
      expiresAt,
    },
    {
      authorId: kael._id,
      mediaUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=900&q=80',
      mediaType: 'image',
      caption: 'Alpine mist',
      expiresAt,
    },
    {
      authorId: sana._id,
      mediaUrl: 'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=900&q=80',
      mediaType: 'image',
      caption: 'Kyoto light',
      expiresAt,
    },
    {
      authorId: devon._id,
      mediaUrl: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=900&q=80',
      mediaType: 'image',
      caption: 'Night sky',
      expiresAt,
    },
    {
      authorId: mira._id,
      mediaUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=900&q=80',
      mediaType: 'image',
      caption: 'Soundcheck',
      expiresAt,
    },
  ]);

  const convos = await ConversationModel.insertMany([
    {
      participants: [aria._id, kael._id],
      lastMessage: 'Sent you the RAW color profile for the Dolomites set!',
      lastSenderId: kael._id,
    },
    {
      participants: [aria._id, sana._id],
      lastMessage: 'Let’s shoot at the Kyoto studio next Thursday.',
      lastSenderId: sana._id,
    },
    {
      participants: [aria._id, mira._id],
      lastMessage: 'Check out the HLS bitrate switch on that Reel.',
      lastSenderId: mira._id,
    },
  ]);

  await MessageModel.insertMany([
    {
      conversationId: convos[0]._id,
      senderId: kael._id,
      text: 'Hey Aria! Just uploaded the new carousel.',
      readBy: [kael._id, aria._id],
    },
    {
      conversationId: convos[0]._id,
      senderId: aria._id,
      text: 'Looks super crisp! Love the framing on slide 2.',
      readBy: [aria._id, kael._id],
    },
    {
      conversationId: convos[0]._id,
      senderId: kael._id,
      text: 'Sent you the RAW color profile for the Dolomites set!',
      readBy: [kael._id],
    },
    {
      conversationId: convos[1]._id,
      senderId: sana._id,
      text: 'Let’s shoot at the Kyoto studio next Thursday.',
      readBy: [sana._id, aria._id],
    },
    {
      conversationId: convos[2]._id,
      senderId: mira._id,
      text: 'Check out the HLS bitrate switch on that Reel.',
      readBy: [mira._id, aria._id],
    },
  ]);

  await NotificationModel.insertMany([
    {
      recipientId: aria._id,
      actorId: kael._id,
      type: 'like',
      entityId: posts[4]._id,
      message: 'liked your photo.',
      isRead: false,
    },
    {
      recipientId: aria._id,
      actorId: sana._id,
      type: 'comment',
      entityId: posts[4]._id,
      message: 'commented: "Love the warm light across that travertine."',
      isRead: false,
    },
    {
      recipientId: aria._id,
      actorId: mira._id,
      type: 'follow',
      entityId: mira._id,
      message: 'started following you.',
      isRead: false,
    },
  ]);

  await SearchHistoryModel.insertMany([
    { userId: aria._id, query: '#minimalism' },
    { userId: aria._id, query: 'tokyo' },
  ]);

  console.log('--- SWAYA MongoDB Seed Complete ---');
  console.log({
    users: await UserModel.countDocuments(),
    follows: await FollowModel.countDocuments(),
    posts: await PostModel.countDocuments(),
    comments: await CommentModel.countDocuments(),
    likes: await LikeModel.countDocuments(),
    stories: await StoryModel.countDocuments(),
    conversations: await ConversationModel.countDocuments(),
    messages: await MessageModel.countDocuments(),
    notifications: await NotificationModel.countDocuments(),
    searchHistories: await SearchHistoryModel.countDocuments(),
  });

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('[Seed Failed]', err);
  process.exit(1);
});
