import React, { useCallback, useEffect, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Heart } from 'lucide-react';
import type { MediaItem } from '@/types/social';

interface ImageGalleryProps {
  media: MediaItem[];
  onDoubleTapLike: () => void;
}

export const ImageGallery: React.FC<ImageGalleryProps> = React.memo(({ media, onDoubleTapLike }) => {
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showHeartBurst, setShowHeartBurst] = useState(false);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());
    emblaApi.on('select', onSelect);
    return () => {
      emblaApi.off('select', onSelect);
    };
  }, [emblaApi]);

  const handleDoubleTap = useCallback(() => {
    onDoubleTapLike();
    setShowHeartBurst(true);
    window.setTimeout(() => setShowHeartBurst(false), 750);
  }, [onDoubleTapLike]);

  const firstAspect = media[0]?.aspectRatio ?? 4 / 5;

  return (
    <div
      className="relative overflow-hidden rounded-sm bg-[var(--sw-surface)] select-none"
      onDoubleClick={handleDoubleTap}
    >
      <div ref={emblaRef} className="overflow-hidden">
        <div className="flex">
          {media.map((item) => (
            <div
              key={item.id}
              className="relative min-w-0 flex-[0_0_100%]"
              style={{ aspectRatio: `${firstAspect}` }}
            >
              {item.lqip && (
                <img
                  src={item.lqip}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-105 object-cover blur-md"
                />
              )}
              <picture>
                {item.avifUrl && <source srcSet={item.avifUrl} type="image/avif" />}
                {item.webpUrl && <source srcSet={item.webpUrl} type="image/webp" />}
                <img
                  src={item.url}
                  alt={item.alt}
                  loading="lazy"
                  decoding="async"
                  className="relative z-10 h-full w-full object-cover"
                />
              </picture>
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {showHeartBurst && (
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1.15, opacity: 1 }}
            exit={{ scale: 1.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 20 }}
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <Heart className="h-24 w-24 fill-white text-white drop-shadow-2xl" />
          </motion.div>
        )}
      </AnimatePresence>

      {media.length > 1 && (
        <>
          {selectedIndex > 0 && (
            <button
              type="button"
              onClick={() => emblaApi?.scrollPrev()}
              className="absolute start-2.5 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white backdrop-blur-xs hover:bg-black/75"
              aria-label="Previous image"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          {selectedIndex < media.length - 1 && (
            <button
              type="button"
              onClick={() => emblaApi?.scrollNext()}
              className="absolute end-2.5 top-1/2 z-20 -translate-y-1/2 rounded-full bg-black/55 p-1.5 text-white backdrop-blur-xs hover:bg-black/75"
              aria-label="Next image"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          <div className="absolute bottom-3 inset-x-0 z-20 flex justify-center gap-1.5">
            {media.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                onClick={() => emblaApi?.scrollTo(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${idx === selectedIndex ? 'w-3 bg-white' : 'w-1.5 bg-white/50'
                  }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
});
ImageGallery.displayName = 'ImageGallery';
