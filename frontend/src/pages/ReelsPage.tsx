import React from 'react';
import { Heart, MessageCircle, Music2, Send } from 'lucide-react';
import { FeatureFlag } from '@/lib/featureFlags';
import { MOCK_POSTS } from '@/mocks/data';
import { VideoPlayer } from '@/components/feed/VideoPlayer';

const REEL_ITEMS = [
  {
    id: 'r-1',
    author: MOCK_POSTS[1].author,
    src: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    poster: MOCK_POSTS[1].media[0].posterUrl,
    caption: 'Live modular set in Shibuya — ABR HLS streaming at 60fps #tokyo #synth',
    audio: 'Mira Takahashi • Midnight Signal',
    likes: '6.4K',
    comments: '128',
  },
  {
    id: 'r-2',
    author: MOCK_POSTS[0].author,
    src: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8',
    poster: MOCK_POSTS[0].media[0].url,
    caption: 'Dawn ridge traverse above the clouds #dolomites #cinema',
    audio: 'Kaelen Mercer • Alpine Echo',
    likes: '12.1K',
    comments: '310',
  },
];

export const ReelsPage: React.FC = () => {
  return (
    <div className="h-[calc(100dvh-7rem)] md:h-[calc(100dvh-2rem)] w-full overflow-y-auto snap-y snap-mandatory no-scrollbar py-2">
      <div className="mx-auto flex max-w-[420px] flex-col items-center gap-6">
        {REEL_ITEMS.map((reel) => (
          <div
            key={reel.id}
            className="relative aspect-[9/16] h-[calc(100dvh-8rem)] md:h-[calc(100dvh-3rem)] snap-start overflow-hidden rounded-2xl bg-black shadow-2xl"
          >
            <FeatureFlag
              name="abr_hls_reels"
              fallback={
                <img
                  src={reel.poster}
                  alt={reel.caption}
                  className="h-full w-full object-cover"
                />
              }
            >
              <VideoPlayer
                src={reel.src}
                poster={reel.poster}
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
              <p className="mt-2 flex items-center gap-1.5 text-xs text-white/80">
                <Music2 className="h-3.5 w-3.5" />
                {reel.audio}
              </p>
            </div>

            <div className="absolute bottom-16 end-3 z-20 flex flex-col items-center gap-5 text-white">
              <div className="flex flex-col items-center gap-1">
                <Heart className="h-7 w-7 drop-shadow" />
                <span className="text-xs font-semibold">{reel.likes}</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <MessageCircle className="h-7 w-7 drop-shadow" />
                <span className="text-xs font-semibold">{reel.comments}</span>
              </div>
              <Send className="h-7 w-7 drop-shadow" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
export default ReelsPage;
