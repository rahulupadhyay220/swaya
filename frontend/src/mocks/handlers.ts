import { graphql, HttpResponse, delay } from 'msw';
import { CURRENT_USER, MOCK_POSTS, MOCK_STORIES, MOCK_USERS } from './data';
import type { CommentItem, PostItem } from '@/types/social';

let postsStore: PostItem[] = structuredClone(MOCK_POSTS);
let usersStore = structuredClone(MOCK_USERS);

export const handlers = [
  graphql.query('GetFeed', async ({ variables }) => {
    await delay(180);
    const offset = Number(variables?.offset ?? 0);
    const limit = Number(variables?.limit ?? 10);
    return HttpResponse.json({
      data: {
        feed: postsStore.slice(offset, offset + limit),
      },
    });
  }),

  graphql.query('GetStories', async () => {
    await delay(120);
    return HttpResponse.json({
      data: {
        stories: MOCK_STORIES,
      },
    });
  }),

  graphql.query('GetSuggestedUsers', async () => {
    await delay(120);
    return HttpResponse.json({
      data: {
        suggestedUsers: usersStore.filter((u) => u.id !== CURRENT_USER.id),
      },
    });
  }),

  graphql.mutation('LikePost', async ({ variables }) => {
    await delay(120);
    const postId = String(variables.postId);
    const post = postsStore.find((p) => p.id === postId);
    if (!post) {
      return HttpResponse.json({ errors: [{ message: 'Post not found' }] });
    }
    post.isLiked = !post.isLiked;
    post.likesCount = Math.max(0, post.likesCount + (post.isLiked ? 1 : -1));
    return HttpResponse.json({
      data: {
        likePost: {
          __typename: 'Post',
          id: post.id,
          isLiked: post.isLiked,
          likesCount: post.likesCount,
        },
      },
    });
  }),

  graphql.mutation('SavePost', async ({ variables }) => {
    await delay(100);
    const postId = String(variables.postId);
    const post = postsStore.find((p) => p.id === postId);
    if (!post) {
      return HttpResponse.json({ errors: [{ message: 'Post not found' }] });
    }
    post.isSaved = !post.isSaved;
    return HttpResponse.json({
      data: {
        savePost: {
          __typename: 'Post',
          id: post.id,
          isSaved: post.isSaved,
        },
      },
    });
  }),

  graphql.mutation('FollowUser', async ({ variables }) => {
    await delay(120);
    const userId = String(variables.userId);
    const user = usersStore.find((u) => u.id === userId);
    if (!user) {
      return HttpResponse.json({ errors: [{ message: 'User not found' }] });
    }
    user.isFollowing = !user.isFollowing;
    return HttpResponse.json({
      data: {
        followUser: {
          __typename: 'User',
          id: user.id,
          isFollowing: user.isFollowing,
        },
      },
    });
  }),

  graphql.mutation('AddComment', async ({ variables }) => {
    await delay(140);
    const postId = String(variables.postId);
    const text = String(variables.text);
    const post = postsStore.find((p) => p.id === postId);
    if (!post) {
      return HttpResponse.json({ errors: [{ message: 'Post not found' }] });
    }
    const newComment: CommentItem = {
      __typename: 'Comment',
      id: `c-${Date.now()}`,
      postId,
      author: CURRENT_USER,
      text,
      createdAt: 'Just now',
      likesCount: 0,
      isLiked: false,
    };
    post.previewComments = [...post.previewComments, newComment];
    post.commentsCount += 1;
    return HttpResponse.json({
      data: {
        addComment: newComment,
      },
    });
  }),

  graphql.mutation('CreatePost', async ({ variables }) => {
    await delay(200);
    const newPost: PostItem = {
      __typename: 'Post',
      id: `p-${Date.now()}`,
      author: CURRENT_USER,
      location: variables.location ? String(variables.location) : 'San Francisco, CA',
      media: [
        {
          __typename: 'MediaItem',
          id: `m-${Date.now()}`,
          type: 'image',
          url: String(variables.mediaUrl),
          aspectRatio: Number(variables.aspectRatio ?? 1),
          alt: String(variables.caption ?? 'New SWAYA post'),
        },
      ],
      caption: String(variables.caption ?? ''),
      likesCount: 0,
      commentsCount: 0,
      isLiked: false,
      isSaved: false,
      createdAt: 'Just now',
      previewComments: [],
    };
    postsStore = [newPost, ...postsStore];
    return HttpResponse.json({
      data: {
        createPost: newPost,
      },
    });
  }),
];
