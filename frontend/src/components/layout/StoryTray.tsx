import React, { useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useDispatch } from 'react-redux';
import type { StoryItem } from '@/types/social';
import { pushModal } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import { StoryTraySkeleton } from '@/components/ui/Skeletons';

interface StoryTrayProps {
  stories: StoryItem[];
  loading?: boolean;
}

export const StoryTray: React.FC<StoryTrayProps> = React.memo(({ stories, loading }) => {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const dispatch = useDispatch<AppDispatch>();

  const virtualizer = useVirtualizer({
    count: stories.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 96,
    horizontal: true,
    overscan: 3,
  });

  if (loading && stories.length === 0) {
    return <StoryTraySkeleton />;
  }

  if (stories.length === 0) {
    return null;
  }

  return (
    <div ref={parentRef} className="no-scrollbar relative mt-3 w-full overflow-x-auto py-1">
      <div className="relative h-[98px]" style={{ width: `${virtualizer.getTotalSize()}px` }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const story = stories[virtualItem.index];
          const previewUrl = story.slides[0]?.mediaUrl ?? story.user.avatarUrl;
          return (
            <div
              key={story.id}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: `${virtualItem.size}px`,
                transform: `translateX(${virtualItem.start}px)`,
              }}
              className="flex justify-center"
            >
              <button
                type="button"
                onClick={() => dispatch(pushModal({ type: 'story', storyId: story.id }))}
                className="group flex w-20 flex-col items-center gap-1.5 text-center"
              >
                <div
                  className={`relative h-20 w-20 overflow-hidden rounded-full bg-[var(--sw-surface)] ${story.hasUnseen ? 'ring-2 ring-[var(--sw-accent)] ring-offset-2 ring-offset-[var(--sw-bg)]' : ''
                    }`}
                >
                  <img
                    src={previewUrl}
                    alt={story.user.username}
                    className="h-full w-full rounded-full object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <span className="w-full truncate text-xs font-medium text-[var(--sw-text-secondary)] group-hover:text-[var(--sw-text)]">
                  {story.user.fullName.split(' ')[0]}
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
});
StoryTray.displayName = 'StoryTray';
