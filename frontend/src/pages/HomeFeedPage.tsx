import React, { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@apollo/client';
import { useDispatch } from 'react-redux';
import { Plus, WarningCircle } from '@phosphor-icons/react';
import { GET_FEED, GET_STORIES } from '@/graphql/operations';
import { cacheMetadata } from '@/lib/offlineCache';
import { pushModal } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import { StoryTray } from '@/components/layout/StoryTray';
import { Feed } from '@/components/feed/Feed';
import { SymbioteThemeToggle } from '@/components/ui/SymbioteThemeToggle';
import type { PostItem, StoryItem } from '@/types/social';

export const HomeFeedPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const [tab, setTab] = useState<'latest' | 'following'>('latest');

  const {
    data: feedData,
    loading: feedLoading,
    error: feedError,
    refetch: refetchFeed,
    fetchMore,
  } = useQuery<{ feed: PostItem[] }>(GET_FEED, {
    variables: { offset: 0, limit: 10 },
  });

  const { data: storiesData, loading: storiesLoading } = useQuery<{ stories: StoryItem[] }>(
    GET_STORIES
  );

  useEffect(() => {
    if (feedData?.feed?.length) {
      void cacheMetadata('home-feed', feedData.feed.slice(0, 5));
    }
  }, [feedData]);

  const handleRefresh = useCallback(async () => {
    await refetchFeed({ offset: 0, limit: 10 });
  }, [refetchFeed]);

  const handleLoadMore = useCallback(async () => {
    const currentLen = feedData?.feed?.length ?? 0;
    if (currentLen === 0) return;
    await fetchMore({
      variables: { offset: currentLen, limit: 5 },
    });
  }, [fetchMore, feedData?.feed?.length]);

  const posts = feedData?.feed ?? [];
  const visiblePosts =
    tab === 'following' ? posts.filter((p) => p.author.isFollowing) : posts;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-20 sm:px-8">
      {/* Sticky Translucent Feed Header */}
      <div className="sticky top-0 z-20 -mx-4 mb-4 flex items-center justify-between border-b border-[var(--sw-border-subtle)] bg-[var(--sw-bg)]/85 px-4 py-3 backdrop-blur-md sm:-mx-8 sm:px-8">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setTab('latest')}
            className={`relative py-1 text-sm font-semibold transition-colors ${
              tab === 'latest'
                ? 'text-[var(--sw-text)]'
                : 'text-[var(--sw-text-muted)] hover:text-[var(--sw-text-secondary)]'
            }`}
          >
            For you
            {tab === 'latest' && (
              <span className="absolute inset-x-0 -bottom-3 h-0.5 rounded-full bg-[var(--sw-accent)]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('following')}
            className={`relative py-1 text-sm font-semibold transition-colors ${
              tab === 'following'
                ? 'text-[var(--sw-text)]'
                : 'text-[var(--sw-text-muted)] hover:text-[var(--sw-text-secondary)]'
            }`}
          >
            Following
            {tab === 'following' && (
              <span className="absolute inset-x-0 -bottom-3 h-0.5 rounded-full bg-[var(--sw-accent)]" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2">
            <SymbioteThemeToggle compact />
          </div>
          <button
            type="button"
            onClick={() => dispatch(pushModal({ type: 'createPost' }))}
            className="flex items-center gap-1.5 rounded-full bg-[var(--sw-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--sw-accent-ink)] shadow-sm transition-all hover:bg-[var(--sw-accent-hover)] active:scale-95"
          >
            <Plus size={14} weight="bold" />
            New post
          </button>
        </div>
      </div>

      {/* Visible Error State if Backend / MongoDB is unreachable */}
      {feedError && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-[var(--sw-like)]/40 bg-[var(--sw-like)]/10 px-4 py-3 text-sm text-[var(--sw-text)]">
          <div className="flex items-center gap-2.5">
            <WarningCircle size={20} weight="fill" className="shrink-0 text-[var(--sw-like)]" />
            <span>Unable to load live feed from backend ({feedError.message}).</span>
          </div>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="shrink-0 rounded-lg bg-[var(--sw-surface)] px-3 py-1 text-xs font-semibold border border-[var(--sw-border)]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Minimal Moments Strip */}
      <StoryTray stories={storiesData?.stories ?? []} loading={storiesLoading} />

      {/* Vertical Series Feed */}
      <div className={(storiesData?.stories?.length ?? 0) > 0 ? 'mt-4' : 'mt-1'}>
        {!feedLoading && !feedError && visiblePosts.length === 0 ? (
          <div className="swaya-card py-14 text-center text-sm text-[var(--sw-text-secondary)]">
            {tab === 'following'
              ? 'Follow creators to see their posts here.'
              : 'No posts yet. Seed MongoDB or create your first post!'}
          </div>
        ) : (
          <Feed
            posts={visiblePosts}
            loading={feedLoading}
            onRefresh={handleRefresh}
            onLoadMore={handleLoadMore}
          />
        )}
      </div>
    </div>
  );
};
export default HomeFeedPage;
