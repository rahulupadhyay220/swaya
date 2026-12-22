export interface UserRecord {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
  isFollowing: boolean;
  isOnline: boolean;
  bio?: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
}

export interface MediaRecord {
  id: string;
  type: 'image' | 'video';
  url: string;
  avifUrl?: string;
  webpUrl?: string;
  lqip?: string;
  hlsUrl?: string;
  posterUrl?: string;
  aspectRatio: number;
  alt: string;
}

export interface CommentRecord {
  id: string;
  postId: string;
  authorId: string;
  text: string;
  createdAt: string;
  likesCount: number;
  isLiked: boolean;
}

export interface PostRecord {
  id: string;
  authorId: string;
  location?: string;
  audioTrack?: string;
  media: MediaRecord[];
  caption: string;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isSaved: boolean;
  createdAt: string;
  previewComments: CommentRecord[];
}

export interface StorySlideRecord {
  id: string;
  mediaUrl: string;
  type: 'image' | 'video';
  durationMs: number;
  createdAt: string;
}

export interface StoryRecord {
  id: string;
  userId: string;
  hasUnseen: boolean;
  slides: StorySlideRecord[];
}

export const SEED_USERS: UserRecord[] = [
  {
    id: 'u-1',
    username: 'aria.vance',
    fullName: 'Aria Vance',
    avatarUrl:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=240&q=80',
    isVerified: true,
    isFollowing: false,
    isOnline: true,
    bio: 'Visual Systems & Motion • San Francisco\nBuilding clean interfaces at @swaya.studio ✨',
    followersCount: 14820,
    followingCount: 412,
    postsCount: 84,
  },
  {
    id: 'u-2',
    username: 'kael.nomad',
    fullName: 'Kaelen Mercer',
    avatarUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80',
    isVerified: true,
    isFollowing: true,
    isOnline: true,
    bio: 'Architectural photography & analog grain.',
    followersCount: 42100,
    followingCount: 318,
    postsCount: 210,
  },
  {
    id: 'u-3',
    username: 'sana.atelier',
    fullName: 'Sana Al-Mansoor',
    avatarUrl:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=240&q=80',
    isVerified: true,
    isFollowing: true,
    isOnline: true,
    bio: 'Ceramics, light & minimalist spaces.',
    followersCount: 19400,
    followingCount: 520,
    postsCount: 142,
  },
  {
    id: 'u-4',
    username: 'devon.frames',
    fullName: 'Devon Brooks',
    avatarUrl:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=80',
    isVerified: false,
    isFollowing: false,
    isOnline: false,
    bio: '35mm street frames & late night coffee.',
    followersCount: 6820,
    followingCount: 490,
    postsCount: 63,
  },
  {
    id: 'u-5',
    username: 'mira.synth',
    fullName: 'Mira Takahashi',
    avatarUrl:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=240&q=80',
    isVerified: true,
    isFollowing: false,
    isOnline: true,
    bio: 'Modular synths & Tokyo neon.',
    followersCount: 88300,
    followingCount: 195,
    postsCount: 305,
  },
  {
    id: 'u-6',
    username: 'theo.craft',
    fullName: 'Theo Lindqvist',
    avatarUrl:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=240&q=80',
    isVerified: false,
    isFollowing: false,
    isOnline: false,
    bio: 'Nordic industrial design.',
    followersCount: 12100,
    followingCount: 280,
    postsCount: 91,
  },
];

export const SEED_STORIES: StoryRecord[] = [
  {
    id: 'st-1',
    userId: 'u-1',
    hasUnseen: false,
    slides: [
      {
        id: 'sl-1',
        mediaUrl:
          'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '2h',
      },
    ],
  },
  {
    id: 'st-2',
    userId: 'u-2',
    hasUnseen: true,
    slides: [
      {
        id: 'sl-2',
        mediaUrl:
          'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '3h',
      },
      {
        id: 'sl-2b',
        mediaUrl:
          'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '2h',
      },
    ],
  },
  {
    id: 'st-3',
    userId: 'u-3',
    hasUnseen: true,
    slides: [
      {
        id: 'sl-3',
        mediaUrl:
          'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '4h',
      },
    ],
  },
  {
    id: 'st-4',
    userId: 'u-4',
    hasUnseen: true,
    slides: [
      {
        id: 'sl-4',
        mediaUrl:
          'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '5h',
      },
    ],
  },
  {
    id: 'st-5',
    userId: 'u-5',
    hasUnseen: true,
    slides: [
      {
        id: 'sl-5',
        mediaUrl:
          'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '6h',
      },
    ],
  },
  {
    id: 'st-6',
    userId: 'u-6',
    hasUnseen: false,
    slides: [
      {
        id: 'sl-6',
        mediaUrl:
          'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=900&q=80',
        type: 'image',
        durationMs: 4500,
        createdAt: '8h',
      },
    ],
  },
];

export const SEED_POSTS: PostRecord[] = [
  {
    id: 'p-1',
    authorId: 'u-2',
    location: 'Dolomites, Italy',
    media: [
      {
        id: 'm-1a',
        type: 'image',
        url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1080&q=85',
        webpUrl:
          'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&fm=webp&w=1080&q=85',
        lqip: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=32&q=20&blur=10',
        aspectRatio: 4 / 5,
        alt: 'Alpine lake reflecting morning mist',
      },
      {
        id: 'm-1b',
        type: 'image',
        url: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1080&q=85',
        webpUrl:
          'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&fm=webp&w=1080&q=85',
        lqip: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=32&q=20&blur=10',
        aspectRatio: 4 / 5,
        alt: 'Foggy mountain ridge at sunrise',
      },
    ],
    caption:
      'First light over the ridge before the valley wakes up. Shot on medium format with @sana.atelier #minimalism #dolomites #analogvibes',
    likesCount: 2841,
    commentsCount: 42,
    isLiked: false,
    isSaved: false,
    createdAt: '2h',
    previewComments: [
      {
        id: 'c-1',
        postId: 'p-1',
        authorId: 'u-3',
        text: 'The dynamic range in that second frame is unreal!',
        createdAt: '1h',
        likesCount: 14,
        isLiked: false,
      },
      {
        id: 'c-2',
        postId: 'p-1',
        authorId: 'u-5',
        text: 'Need to visit this trail next autumn.',
        createdAt: '45m',
        likesCount: 5,
        isLiked: false,
      },
    ],
  },
  {
    id: 'p-2',
    authorId: 'u-5',
    location: 'Shibuya, Tokyo',
    audioTrack: 'Mira Takahashi • Midnight Signal',
    media: [
      {
        id: 'm-2',
        type: 'video',
        url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        hlsUrl: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
        posterUrl:
          'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1080&q=80',
        aspectRatio: 16 / 9,
        alt: 'Adaptive HLS live stage synth stream',
      },
    ],
    caption:
      'Testing our adaptive bitrate HLS stream pipeline for live modular sets. Crisp 60fps playback even on mobile data. #synthwave #tokyo #swayalive',
    likesCount: 6412,
    commentsCount: 128,
    isLiked: true,
    isSaved: true,
    createdAt: '4h',
    previewComments: [
      {
        id: 'c-3',
        postId: 'p-2',
        authorId: 'u-2',
        text: 'Zero buffering on switch—sounds clean!',
        createdAt: '3h',
        likesCount: 22,
        isLiked: true,
      },
    ],
  },
  {
    id: 'p-3',
    authorId: 'u-3',
    location: 'Kyoto Studio',
    media: [
      {
        id: 'm-3',
        type: 'image',
        url: 'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=1080&q=85',
        webpUrl:
          'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&fm=webp&w=1080&q=85',
        lqip: 'https://images.unsplash.com/photo-1618220179428-22790b461013?auto=format&fit=crop&w=32&q=20&blur=10',
        aspectRatio: 1,
        alt: 'Warm sunlit minimalist living room',
      },
    ],
    caption:
      'Afternoon shadows across raw travertine and oak. Calm spaces make for sharper thinking. #interiordesign #kyoto #architecture',
    likesCount: 1930,
    commentsCount: 27,
    isLiked: false,
    isSaved: false,
    createdAt: '7h',
    previewComments: [],
  },
  {
    id: 'p-4',
    authorId: 'u-4',
    location: 'Brooklyn, NY',
    media: [
      {
        id: 'm-4a',
        type: 'image',
        url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1080&q=85',
        aspectRatio: 4 / 5,
        alt: 'Starry night sky over snowy peaks',
      },
      {
        id: 'm-4b',
        type: 'image',
        url: 'https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?auto=format&fit=crop&w=1080&q=85',
        aspectRatio: 4 / 5,
        alt: 'Minimalist studio lamp',
      },
    ],
    caption:
      'Weekend archive dump. Swipe for studio lighting setups and late-night color grading experiments. #photography #colorgrading',
    likesCount: 942,
    commentsCount: 15,
    isLiked: false,
    isSaved: false,
    createdAt: '11h',
    previewComments: [],
  },
];
