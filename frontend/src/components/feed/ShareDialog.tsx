import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery } from '@apollo/client';
import { Copy, Send, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { GET_SUGGESTED_USERS } from '@/graphql/operations';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import type { UserSummary } from '@/types/social';

export const ShareDialog: React.FC<{ postId: string; onClose: () => void }> = ({
  postId,
  onClose,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const { data } = useQuery<{ suggestedUsers: UserSummary[] }>(GET_SUGGESTED_USERS);

  const sendToUser = (username: string) => {
    dispatch(addToast({ message: `Sent post to @${username}`, variant: 'success' }));
    onClose();
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-md -translate-y-1/2 rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-4 shadow-2xl focus:outline-none"
        >
          <div className="flex items-center justify-between border-b border-[var(--sw-border-subtle)] pb-3">
            <Dialog.Title className="text-base font-bold">Share</Dialog.Title>
            <button type="button" onClick={onClose} aria-label="Close share dialog">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {(data?.suggestedUsers ?? []).slice(0, 4).map((u) => (
              <div key={u.id} className="flex items-center justify-between py-1.5">
                <div className="flex items-center gap-3">
                  <img
                    src={u.avatarUrl}
                    alt={u.username}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-sm font-semibold">{u.username}</p>
                    <p className="text-xs text-[var(--sw-text-secondary)]">{u.fullName}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => sendToUser(u.username)}
                  className="flex items-center gap-1.5 rounded-lg bg-[var(--sw-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--sw-accent-hover)]"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(`${window.location.origin}/?post=${postId}`);
              dispatch(addToast({ message: 'Post link copied', variant: 'success' }));
              onClose();
            }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--sw-border)] py-2.5 text-sm font-semibold hover:bg-[var(--sw-surface-hover)]"
          >
            <Copy className="h-4 w-4" />
            Copy link
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
