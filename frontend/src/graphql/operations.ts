import { gql } from '@apollo/client';

export const USER_FIELDS = gql`
  fragment UserFields on User {
    id
    username
    fullName
    avatarUrl
    isVerified
    isFollowing
    isOnline
    bio
    followersCount
    followingCount
    postsCount
  }
`;

export const POST_FIELDS = gql`
  ${USER_FIELDS}
  fragment PostFields on Post {
    id
    location
    audioTrack
    caption
    likesCount
    commentsCount
    isLiked
    isSaved
    createdAt
    author {
      ...UserFields
    }
    media {
      id
      type
      url
      avifUrl
      webpUrl
      lqip
      hlsUrl
      posterUrl
      aspectRatio
      alt
    }
    previewComments {
      id
      postId
      text
      createdAt
      likesCount
      isLiked
      author {
        ...UserFields
      }
    }
  }
`;

export const GET_FEED = gql`
  ${POST_FIELDS}
  query GetFeed($offset: Int, $limit: Int) {
    feed(offset: $offset, limit: $limit) {
      ...PostFields
    }
  }
`;

export const GET_STORIES = gql`
  ${USER_FIELDS}
  query GetStories {
    stories {
      id
      hasUnseen
      user {
        ...UserFields
      }
      slides {
        id
        mediaUrl
        type
        durationMs
        createdAt
      }
    }
  }
`;

export const GET_SUGGESTED_USERS = gql`
  ${USER_FIELDS}
  query GetSuggestedUsers {
    suggestedUsers {
      ...UserFields
    }
  }
`;

export const LIKE_POST = gql`
  mutation LikePost($postId: ID!) {
    likePost(postId: $postId) {
      id
      isLiked
      likesCount
    }
  }
`;

export const SAVE_POST = gql`
  mutation SavePost($postId: ID!) {
    savePost(postId: $postId) {
      id
      isSaved
    }
  }
`;

export const FOLLOW_USER = gql`
  mutation FollowUser($userId: ID!) {
    followUser(userId: $userId) {
      id
      isFollowing
    }
  }
`;

export const ADD_COMMENT = gql`
  ${USER_FIELDS}
  mutation AddComment($postId: ID!, $text: String!) {
    addComment(postId: $postId, text: $text) {
      id
      postId
      text
      createdAt
      likesCount
      isLiked
      author {
        ...UserFields
      }
    }
  }
`;

export const CREATE_POST = gql`
  ${POST_FIELDS}
  mutation CreatePost($caption: String!, $mediaUrl: String!, $aspectRatio: Float, $location: String) {
    createPost(caption: $caption, mediaUrl: $mediaUrl, aspectRatio: $aspectRatio, location: $location) {
      ...PostFields
    }
  }
`;
