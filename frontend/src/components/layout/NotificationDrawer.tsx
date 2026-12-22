import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { MOCK_NOTIFICATIONS } from '@/mocks/data';
import { setUnreadNotifications } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';

interface NotificationDrawerProps {
  onClose: () => void;
}

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({ onClose }) => {
  const dispatch = useDispatch<AppDispatch>();

  const markAllRead = () => {
    dispatch(setUnreadNotifications(0));
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 start-0 z-50 flex w-full max-w-sm flex-col border-e border-[var(--sw-border)] bg-[var(--sw-bg)] p-5 shadow-2xl focus:outline-none"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[var(--sw-border-subtle)]">
            <Dialog.Title className="text-lg font-bold">Notifications</Dialog.Title>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-semibold text-[var(--sw-accent)] hover:underline"
              >
                Mark all read
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1 hover:bg-[var(--sw-surface-hover)]"
                aria-label="Close notifications"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
            {MOCK_NOTIFICATIONS.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl p-2 hover:bg-[var(--sw-surface-hover)]"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={item.actor.avatarUrl}
                    alt={item.actor.username}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                  <p className="text-sm leading-snug">
                    <span className="font-semibold">{item.actor.username}</span>{' '}
                    <span className="text-[var(--sw-text-secondary)]">{item.message}</span>{' '}
                    <span className="text-xs text-[var(--sw-text-muted)]">{item.createdAt}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
