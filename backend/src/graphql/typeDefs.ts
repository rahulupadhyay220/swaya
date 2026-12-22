export const typeDefs = `#graphql
  type User {
    id: ID!
    username: String!
    fullName: String!
    avatarUrl: String!
    isVerified: Boolean!
    isFollowing: Boolean!
    isOnline: Boolean
    bio: String
    followersCount: Int
    followingCount: Int
    postsCount: Int
  }

  type MediaItem {
    id: ID!
    type: String!
    url: String!
    avifUrl: String
    webpUrl: String
    lqip: String
    hlsUrl: String
    posterUrl: String
    aspectRatio: Float!
    alt: String!
  }

  type Comment {
    id: ID!
    postId: ID!
    author: User!
    text: String!
    createdAt: String!
    likesCount: Int!
    isLiked: Boolean!
  }

  type Post {
    id: ID!
    author: User!
    location: String
    audioTrack: String
    media: [MediaItem!]!
    caption: String!
    likesCount: Int!
    commentsCount: Int!
    isLiked: Boolean!
    isSaved: Boolean!
    createdAt: String!
    previewComments: [Comment!]!
  }

  type StorySlide {
    id: ID!
    mediaUrl: String!
    type: String!
    durationMs: Int!
    createdAt: String!
  }

  type Story {
    id: ID!
    user: User!
    hasUnseen: Boolean!
    slides: [StorySlide!]!
  }

  type Query {
    feed(offset: Int, limit: Int): [Post!]!
    stories: [Story!]!
    suggestedUsers: [User!]!
  }

  type Mutation {
    likePost(postId: ID!): Post!
    savePost(postId: ID!): Post!
    followUser(userId: ID!): User!
    addComment(postId: ID!, text: String!): Comment!
    createPost(caption: String!, mediaUrl: String!, aspectRatio: Float, location: String): Post!
  }
`;
