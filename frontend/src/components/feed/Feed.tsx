import React, { useEffect } from 'react';
import { scheduleIdleTask } from '@/lib/idleTask';
import { useInViewViewport } from '@/hooks/useInViewViewport';
import type { PostItem } from '@/types/social';
import { PostCard } from './PostCard';
import { PostCardSkeleton } from '@/components/ui/Skeletons';

interface FeedProps {
  posts: PostItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onLoadMore: () => Promise<void>;
}

export const Feed: React.FC<FeedProps> = ({ posts, loading, onLoadMore }) => {
  const { ref: sentinelRef, inView: sentinelInView } = useInViewViewport<HTMLDivElement>({
    rootMargin: '600px',
    threshold: 0,
  });

  useEffect(() => {
    if (sentinelInView && !loading && posts.length > 0) {
      void onLoadMore();
    }
  }, [sentinelInView, loading, posts.length, onLoadMore]);

  useEffect(() => {
    const handle = scheduleIdleTask(() => {
      posts.slice(0, 6).forEach((p) => {
        const url = p.media[0]?.webpUrl ?? p.media[0]?.url;
        if (url && p.media[0]?.type === 'image') {
          const img = new Image();
          img.src = url;
        }
      });
    });
    return () => {
      void handle;
    };
  }, [posts]);

  if (loading && posts.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PostCardSkeleton />
        <PostCardSkeleton />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-6">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <div ref={sentinelRef} className="h-10" />
    </div>
  );
};
