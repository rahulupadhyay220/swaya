import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useMutation, useApolloClient } from '@apollo/client';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { ADD_COMMENT, POST_FIELDS } from '@/graphql/operations';
import { addToast, pushModal } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';
import type { PostItem } from '@/types/social';

interface CommentSectionProps {
  post: PostItem;
}

export const CommentSection: React.FC<CommentSectionProps> = React.memo(({ post }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);
  const [text, setText] = useState('');
  const [addComment] = useMutation(ADD_COMMENT);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');

    try {
      await addComment({
        variables: { postId: post.id, text: trimmed },
        optimisticResponse: currentUser
          ? {
              addComment: {
                __typename: 'Comment',
                id: `temp-${Date.now()}`,
                postId: post.id,
                text: trimmed,
                createdAt: 'Just now',
                likesCount: 0,
                isLiked: false,
                author: {
                  __typename: 'User',
                  id: currentUser.id,
                  username: currentUser.username,
                  fullName: currentUser.fullName,
                  avatarUrl: currentUser.avatarUrl,
                  isVerified: currentUser.isVerified ?? false,
                },
              },
            }
          : undefined,
        update(cache, { data }) {
          if (!data?.addComment) return;
          cache.modify({
            id: cache.identify({ __typename: 'Post', id: post.id }),
            fields: {
              previewComments(existing = []) {
                return [...existing, data.addComment];
              },
              commentsCount(prev = 0) {
                return prev + 1;
              },
            },
          });
        },
      });
    } catch {
      dispatch(addToast({ message: 'Could not post comment', variant: 'error' }));
    }
  };

  return (
    <div className="mt-1.5 px-3 sm:px-0">
      {post.commentsCount > 0 && (
        <button
          type="button"
          onClick={() => dispatch(pushModal({ type: 'comments', postId: post.id }))}
          className="text-sm text-[var(--sw-text-secondary)] hover:underline"
        >
          {t('feed.viewAllComments', { count: post.commentsCount })}
        </button>
      )}

      {post.previewComments.slice(-2).map((c) => (
        <p key={c.id} className="mt-1 text-sm">
          <span className="font-semibold me-1.5">{c.author.username}</span>
          <span>{c.text}</span>
        </p>
      ))}

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-2 flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('feed.addComment')}
          className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--sw-text-muted)]"
        />
        {text.trim().length > 0 && (
          <button
            type="submit"
            className="text-sm font-semibold text-[var(--sw-accent)] hover:text-[var(--sw-accent-hover)]"
          >
            {t('feed.post')}
          </button>
        )}
      </form>
    </div>
  );
});
CommentSection.displayName = 'CommentSection';

export const CommentSectionModal: React.FC<{ postId: string; onClose: () => void }> = ({
  postId,
  onClose,
}) => {
  const client = useApolloClient();
  const post = client.readFragment<PostItem>({
    id: `Post:${postId}`,
    fragment: POST_FIELDS,
    fragmentName: 'PostFields',
  });
  const [text, setText] = useState('');
  const [addComment] = useMutation(ADD_COMMENT);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    await addComment({
      variables: { postId, text: trimmed },
      update(cache, { data }) {
        if (!data?.addComment) return;
        cache.modify({
          id: `Post:${postId}`,
          fields: {
            previewComments(existing = []) {
              return [...existing, data.addComment];
            },
            commentsCount(prev = 0) {
              return prev + 1;
            },
          },
        });
      },
    });
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-[80vh] max-w-lg -translate-y-1/2 flex-col rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] shadow-2xl focus:outline-none"
        >
          <div className="flex items-center justify-between border-b border-[var(--sw-border-subtle)] px-4 py-3">
            <Dialog.Title className="text-base font-bold">Comments</Dialog.Title>
            <button type="button" onClick={onClose} aria-label="Close comments">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {post?.previewComments.length ? (
              post.previewComments.map((c) => (
                <div key={c.id} className="flex items-start gap-3">
                  <img
                    src={c.author.avatarUrl}
                    alt={c.author.username}
                    className="h-8 w-8 rounded-full object-cover"
                  />
                  <div className="text-sm">
                    <span className="font-semibold me-1.5">{c.author.username}</span>
                    <span>{c.text}</span>
                    <div className="mt-1 text-xs text-[var(--sw-text-muted)]">{c.createdAt}</div>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-8 text-center text-sm text-[var(--sw-text-secondary)]">
                No comments yet. Start the conversation.
              </p>
            )}
          </div>
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex items-center gap-2 border-t border-[var(--sw-border-subtle)] px-4 py-3"
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add a comment..."
              className="flex-1 bg-transparent text-sm outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="text-sm font-semibold text-[var(--sw-accent)] disabled:opacity-40"
            >
              Post
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
