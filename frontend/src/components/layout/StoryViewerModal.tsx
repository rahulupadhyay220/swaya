import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useQuery } from '@apollo/client';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { GET_STORIES } from '@/graphql/operations';
import { apiFetch } from '@/lib/apiClient';
import type { StoryItem } from '@/types/social';

interface StoryViewerModalProps {
  storyId: string;
  onClose: () => void;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({ storyId, onClose }) => {
  const { data } = useQuery<{ stories: StoryItem[] }>(GET_STORIES);
  const stories = data?.stories ?? [];
  const initialIdx = Math.max(0, stories.findIndex((s) => s.id === storyId));
  const [storyIdx, setStoryIdx] = useState(initialIdx);
  const [slideIdx, setSlideIdx] = useState(0);
  const [progress, setProgress] = useState(0);

  const currentStory = stories[storyIdx] ?? stories[0];
  const currentSlide = currentStory?.slides[slideIdx] ?? currentStory?.slides[0];

  useEffect(() => {
    if (currentSlide?.id) {
      void apiFetch(`/api/stories/${currentSlide.id}/view`, { method: 'POST' }).catch(() => undefined);
    }
  }, [currentSlide?.id]);

  useEffect(() => {
    if (!currentStory || !currentSlide) return;
    setProgress(0);
    const duration = currentSlide.durationMs ?? 4500;
    const stepMs = 50;
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / duration) * 100;
        if (next >= 100) {
          if (slideIdx + 1 < currentStory.slides.length) {
            setSlideIdx((s) => s + 1);
          } else if (storyIdx + 1 < stories.length) {
            setStoryIdx((i) => i + 1);
            setSlideIdx(0);
          } else {
            onClose();
          }
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [storyIdx, slideIdx, currentStory, currentSlide, stories.length, onClose]);

  if (!currentStory || !currentSlide) return null;

  const handlePrev = () => {
    if (slideIdx > 0) {
      setSlideIdx((s) => s - 1);
    } else if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setSlideIdx(0);
    }
  };

  const handleNext = () => {
    if (slideIdx + 1 < currentStory.slides.length) {
      setSlideIdx((s) => s + 1);
    } else if (storyIdx + 1 < stories.length) {
      setStoryIdx((i) => i + 1);
      setSlideIdx(0);
    } else {
      onClose();
    }
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 focus:outline-none"
        >
          <Dialog.Title className="sr-only">
            Story by {currentStory.user.username}
          </Dialog.Title>
          <div className="relative aspect-[9/16] h-[88vh] max-h-[820px] w-auto max-w-full overflow-hidden rounded-2xl bg-neutral-900 shadow-2xl">
            <div className="absolute inset-x-3 top-3 z-20 flex gap-1">
              {currentStory.slides.map((sl, i) => (
                <div key={sl.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
                  <div
                    className="h-full bg-white transition-[width] duration-75"
                    style={{
                      width: i < slideIdx ? '100%' : i === slideIdx ? `${progress}%` : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="absolute inset-x-3 top-6 z-20 flex items-center justify-between text-white">
              <div className="flex items-center gap-2.5">
                <img
                  src={currentStory.user.avatarUrl}
                  alt={currentStory.user.username}
                  className="h-8 w-8 rounded-full object-cover ring-1 ring-white/40"
                />
                <span className="text-sm font-semibold">{currentStory.user.username}</span>
                <span className="text-xs text-white/70">{currentSlide.createdAt}</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
                aria-label="Close story"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <img
              src={currentSlide.mediaUrl}
              alt="Story slide"
              className="h-full w-full object-cover"
            />

            <button
              type="button"
              onClick={handlePrev}
              className="absolute inset-y-0 start-0 z-10 flex w-1/3 items-center justify-start ps-2 text-white/70 hover:text-white"
              aria-label="Previous story"
            >
              <ChevronLeft className="h-7 w-7 drop-shadow" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute inset-y-0 end-0 z-10 flex w-1/3 items-center justify-end pe-2 text-white/70 hover:text-white"
              aria-label="Next story"
            >
              <ChevronRight className="h-7 w-7 drop-shadow" />
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
