import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { useDispatch, useSelector } from 'react-redux';
import { Volume2, VolumeX, Play } from 'lucide-react';
import { useInViewViewport } from '@/hooks/useInViewViewport';
import { toggleGlobalMuted } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  aspectRatio?: number;
  className?: string;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = React.memo(
  ({ src, poster, aspectRatio = 16 / 9, className = '' }) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const dispatch = useDispatch<AppDispatch>();
    const muted = useSelector((s: RootState) => s.ui.globalMuted);
    const [pausedByUser, setPausedByUser] = useState(false);
    const { ref: containerRef, inView } = useInViewViewport<HTMLDivElement>({ threshold: 0.6 });

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;

      let hls: Hls | null = null;
      const isHls = src.endsWith('.m3u8');

      if (isHls && Hls.isSupported()) {
        hls = new Hls({
          startLevel: 0, // Instant low-res startup, ABR steps up automatically
          capLevelToPlayerSize: true,
        });
        hls.loadSource(src);
        hls.attachMedia(video);
      } else {
        video.src = src;
      }

      return () => {
        hls?.destroy();
      };
    }, [src]);

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;
      video.muted = muted;
    }, [muted]);

    useEffect(() => {
      const video = videoRef.current;
      if (!video) return;
      if (inView && !pausedByUser) {
        void video.play().catch(() => {
          // Autoplay blocked by browser policy until user gesture
        });
      } else {
        video.pause();
      }
    }, [inView, pausedByUser]);

    const handleTogglePlay = () => {
      const video = videoRef.current;
      if (!video) return;
      if (video.paused) {
        setPausedByUser(false);
        void video.play().catch(() => undefined);
      } else {
        setPausedByUser(true);
        video.pause();
      }
    };

    return (
      <div
        ref={containerRef}
        className={`relative overflow-hidden rounded-sm bg-black ${className}`}
        style={{ aspectRatio: `${aspectRatio}` }}
      >
        <video
          ref={videoRef}
          poster={poster}
          playsInline
          loop
          muted={muted}
          preload="metadata"
          onClick={handleTogglePlay}
          className="h-full w-full cursor-pointer object-cover"
        />

        {pausedByUser && (
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label="Play video"
            className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
          >
            <Play className="h-7 w-7 fill-white ps-0.5" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dispatch(toggleGlobalMuted());
          }}
          aria-label={muted ? 'Unmute video' : 'Mute video'}
          className="absolute bottom-3 end-3 z-10 rounded-full bg-black/60 p-2 text-white backdrop-blur-xs hover:bg-black/80"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>
    );
  }
);
VideoPlayer.displayName = 'VideoPlayer';
