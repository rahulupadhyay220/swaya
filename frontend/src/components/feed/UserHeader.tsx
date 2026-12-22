import React from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { BadgeCheck, MoreHorizontal } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import type { PostItem } from '@/types/social';

interface UserHeaderProps {
  post: PostItem;
}

export const UserHeader: React.FC<UserHeaderProps> = React.memo(({ post }) => {
  const dispatch = useDispatch<AppDispatch>();

  return (
    <div className="flex items-center justify-between pb-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <img
          src={post.author.avatarUrl}
          alt={post.author.username}
          className="h-8 w-8 shrink-0 rounded-full object-cover"
          loading="lazy"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm">
            <span className="truncate font-semibold text-[var(--sw-text)]">
              {post.author.fullName}
            </span>
            {post.author.isVerified && (
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[var(--sw-verified)] text-white" />
            )}
            <span className="text-xs text-[var(--sw-text-muted)]">· {post.createdAt}</span>
          </div>
          {(post.location || post.audioTrack) && (
            <p className="truncate text-xs text-[var(--sw-text-muted)]">
              {post.audioTrack ?? post.location}
            </p>
          )}
        </div>
      </div>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="rounded-lg p-1.5 text-[var(--sw-text-muted)] hover:bg-[var(--sw-surface-hover)] hover:text-[var(--sw-text)]"
            aria-label="Post options"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={4}
            className="z-50 min-w-[170px] rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-1 text-sm shadow-xl"
          >
            <DropdownMenu.Item
              onSelect={() => {
                void navigator.clipboard?.writeText(window.location.href);
                dispatch(addToast({ message: 'Link copied to clipboard', variant: 'success' }));
              }}
              className="cursor-pointer rounded-lg px-3 py-2 outline-none hover:bg-[var(--sw-surface-hover)]"
            >
              Copy link
            </DropdownMenu.Item>
            <DropdownMenu.Item
              onSelect={() => dispatch(addToast({ message: 'Post muted', variant: 'info' }))}
              className="cursor-pointer rounded-lg px-3 py-2 outline-none hover:bg-[var(--sw-surface-hover)]"
            >
              Not interested
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-[var(--sw-border-subtle)]" />
            <DropdownMenu.Item
              onSelect={() => dispatch(addToast({ message: 'Report submitted', variant: 'info' }))}
              className="cursor-pointer rounded-lg px-3 py-2 text-[var(--sw-like)] outline-none hover:bg-[var(--sw-surface-hover)]"
            >
              Report
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
});
UserHeader.displayName = 'UserHeader';
