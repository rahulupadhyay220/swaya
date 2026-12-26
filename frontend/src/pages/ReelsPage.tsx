import React, { useEffect, useRef, useState } from 'react';
import { Eye, Heart, MessageCircle, Music2, Send } from 'lucide-react';
import { FeatureFlag } from '@/lib/featureFlags';
import { apiFetch } from '@/lib/apiClient';
import { getRealtimeSocket } from '@/hooks/useRealtime';
import { VideoPlayer } from '@/components/feed/VideoPlayer';
import type { PostItem } from '@/types/social';

export const ReelsPage: React.FC = () => {
  const [reels, setReels] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const viewedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    void apiFetch<{ posts: PostItem[] }>('/api/reels')
      .then((res) => {
        if (cancelled) return;
        const list = res.posts ?? [];
        setReels(list);
        for (const r of list) {
          if (!viewedRef.current.has(r.id)) {
            viewedRef.current.add(r.id);
            void apiFetch<{ viewsCount: number }>(`/api/posts/${r.id}/view`, { method: 'POST' })
              .then((v) => {
                setReels((prev) =>
                  prev.map((item) => (item.id === r.id ? { ...item, viewsCount: v.viewsCount } : item))
                );
              })
              .catch(() => undefined);
          }
        }
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const socket = getRealtimeSocket();
    const onView = (payload: { postId: string; viewsCount: number }) => {
      setReels((prev) =>
        prev.map((r) => (r.id === payload.postId ? { ...r, viewsCount: payload.viewsCount } : r))
      );
    };
    socket?.on('reel:view', onView);

    return () => {
      cancelled = true;
      socket?.off('reel:view', onView);
    };
  }, []);

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center text-sm text-[var(--sw-text-secondary)]">
        Loading reels...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-[70vh] items-center justify-center text-sm text-[var(--sw-like)]">
        Failed to load reels: {error}
      </div>
    );
  }

  if (reels.length === 0) {
    return (
      <div className="flex h-[70vh] items-center justify-center text-sm text-[var(--sw-text-secondary)]">
        No reels found in MongoDB.
      </div>
    );
  }

  return (
    <div className="h-[calc(100dvh-7rem)] md:h-[calc(100dvh-2rem)] w-full overflow-y-auto snap-y snap-mandatory no-scrollbar py-2">
      <div className="mx-auto flex max-w-[420px] flex-col items-center gap-6">
        {reels.map((reel) => {
          const media = reel.media[0];
          return (
            <div
              key={reel.id}
              className="relative aspect-[9/16] h-[calc(100dvh-8rem)] md:h-[calc(100dvh-3rem)] snap-start overflow-hidden rounded-2xl bg-black shadow-2xl"
            >
              <FeatureFlag
                name="abr_hls_reels"
                fallback={
                  <img
                    src={media?.posterUrl ?? media?.url}
                    alt={reel.caption}
                    className="h-full w-full object-cover"
                  />
                }
              >
                <VideoPlayer
                  src={media?.hlsUrl ?? media?.url ?? ''}
                  poster={media?.posterUrl}
                  aspectRatio={9 / 16}
                  className="h-full w-full"
                />
              </FeatureFlag>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 text-white">
                <div className="flex items-center gap-2.5">
                  <img
                    src={reel.author.avatarUrl}
                    alt={reel.author.username}
                    className="h-8 w-8 rounded-full object-cover ring-1 ring-white/50"
                  />
                  <span className="text-sm font-semibold">{reel.author.username}</span>
                </div>
                <p className="mt-2 text-sm leading-snug">{reel.caption}</p>
                {reel.audioTrack && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-white/80">
                    <Music2 className="h-3.5 w-3.5" />
                    {reel.audioTrack}
                  </p>
                )}
              </div>

              <div className="absolute bottom-16 end-3 z-20 flex flex-col items-center gap-5 text-white">
                <div className="flex flex-col items-center gap-1">
                  <Heart className="h-7 w-7 drop-shadow" />
                  <span className="text-xs font-semibold">{reel.likesCount.toLocaleString()}</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <MessageCircle className="h-7 w-7 drop-shadow" />
                  <span className="text-xs font-semibold">{reel.commentsCount}</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <Eye className="h-7 w-7 drop-shadow" />
                  <span className="text-xs font-semibold">{(reel.viewsCount ?? 0).toLocaleString()}</span>
                </div>
                <Send className="h-7 w-7 drop-shadow" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
export default ReelsPage;
