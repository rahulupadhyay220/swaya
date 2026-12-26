export interface UserSummary {
  __typename: 'User';
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string;
  coverUrl?: string;
  isVerified: boolean;
  isFollowing: boolean;
  isOnline?: boolean;
  bio?: string;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
}

export interface MediaItem {
  __typename: 'MediaItem';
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

export interface CommentItem {
  __typename: 'Comment';
  id: string;
  postId: string;
  author: UserSummary;
  text: string;
  createdAt: string;
  likesCount: number;
  isLiked: boolean;
  replies?: CommentItem[];
}

export interface PostItem {
  __typename: 'Post';
  id: string;
  type?: 'post' | 'reel';
  author: UserSummary;
  location?: string;
  audioTrack?: string;
  media: MediaItem[];
  caption: string;
  likesCount: number;
  commentsCount: number;
  viewsCount?: number;
  isLiked: boolean;
  isSaved: boolean;
  hideLikeCount?: boolean;
  commentsDisabled?: boolean;
  allowReuse?: boolean;
  createdAt: string;
  previewComments: CommentItem[];
}

export interface StorySlide {
  id: string;
  mediaUrl: string;
  type: 'image' | 'video';
  durationMs: number;
  createdAt: string;
}

export interface StoryItem {
  __typename: 'Story';
  id: string;
  user: UserSummary;
  hasUnseen: boolean;
  slides: StorySlide[];
}

export interface NotificationItem {
  id: string;
  type: 'like' | 'comment' | 'follow' | 'mention' | 'dm';
  actor: UserSummary;
  message: string;
  count?: number;
  bucket?: 'today' | 'this_week' | 'earlier';
  postId?: string;
  postThumbnail?: string;
  createdAt: string;
  read: boolean;
}

export interface DirectMessage {
  id: string;
  threadId: string;
  senderId: string;
  text: string;
  createdAt: string;
  status: 'sent' | 'delivered' | 'read';
}

export interface ChatThread {
  id: string;
  participant: UserSummary;
  lastMessage: string;
  updatedAt: string;
  unreadCount: number;
  isTyping?: boolean;
  messages: DirectMessage[];
}
