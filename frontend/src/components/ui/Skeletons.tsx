import React from 'react';

export const StoryTraySkeleton: React.FC = () => (
  <div className="flex items-center gap-4 overflow-hidden px-2 py-3">
    {Array.from({ length: 7 }).map((_, i) => (
      <div key={i} className="flex shrink-0 flex-col items-center gap-2">
        <div className="swaya-shimmer h-16 w-16 rounded-full" />
        <div className="swaya-shimmer h-3 w-12 rounded" />
      </div>
    ))}
  </div>
);

export const PostCardSkeleton: React.FC = () => (
  <div className="w-full border-b border-[var(--sw-border-subtle)] pb-5">
    <div className="flex items-center justify-between px-3 py-3">
      <div className="flex items-center gap-3">
        <div className="swaya-shimmer h-8 w-8 rounded-full" />
        <div className="space-y-1.5">
          <div className="swaya-shimmer h-3 w-28 rounded" />
          <div className="swaya-shimmer h-2.5 w-20 rounded" />
        </div>
      </div>
      <div className="swaya-shimmer h-5 w-5 rounded" />
    </div>
    <div className="swaya-shimmer aspect-[4/5] w-full rounded-sm" />
    <div className="space-y-2 px-3 pt-3">
      <div className="swaya-shimmer h-3.5 w-24 rounded" />
      <div className="swaya-shimmer h-3 w-3/4 rounded" />
      <div className="swaya-shimmer h-3 w-1/2 rounded" />
    </div>
  </div>
);

export const ProfileGridSkeleton: React.FC = () => (
  <div className="grid grid-cols-3 gap-1">
    {Array.from({ length: 9 }).map((_, i) => (
      <div key={i} className="swaya-shimmer aspect-square w-full" />
    ))}
  </div>
);
