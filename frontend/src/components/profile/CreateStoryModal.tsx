import React, { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Upload, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { apolloClient } from '@/graphql/apolloClient';
import { apiFetch } from '@/lib/apiClient';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';

export interface OwnerStory {
  id: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  isArchived?: boolean;
  allowComments?: boolean;
  isAiGenerated?: boolean;
  createdAt: string;
  viewersCount: number;
  viewers: Array<{
    id: string;
    username: string;
    fullName: string;
    avatarUrl: string;
    isVerified: boolean;
  }>;
}

interface CreateStoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (story: OwnerStory) => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  open,
  onOpenChange,
  onCreated,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<'everyone' | 'close_friends'>('everyone');
  const [saveToGallery, setSaveToGallery] = useState(false);
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void apiFetch<{ settings?: { saveToGallery?: boolean } }>('/api/stories/settings')
      .then((res) => {
        setSaveToGallery(Boolean(res.settings?.saveToGallery));
      })
      .catch(() => undefined);
  }, [open]);

  const resetForm = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setCaption('');
    setProgress(0);
    setDragging(false);
    setError(null);
  };

  const applyFile = (picked: File) => {
    if (!picked.type.startsWith('image/') && !picked.type.startsWith('video/')) {
      setError('Please choose an image or video file.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setMediaType(picked.type.startsWith('video/') ? 'video' : 'image');
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (picked) applyFile(picked);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) applyFile(dropped);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    setSubmitting(true);
    setError(null);
    setProgress(15);

    try {
      const presign = await apiFetch<{
        uploadUrl: string;
        publicUrl: string;
        mode: 's3' | 'mock';
      }>('/api/media/presign', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name || `story.${mediaType === 'video' ? 'mp4' : 'jpg'}`,
          contentType: file.type || (mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
          fileSize: file.size,
          purpose: 'story',
        }),
      });

      if (presign.mode === 'mock') {
        throw new Error('Media storage is not configured on the server yet.');
      }

      setProgress(45);
      const uploadRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });

      if (!uploadRes.ok) {
        throw new Error(`Upload failed (${uploadRes.status})`);
      }

      setProgress(80);
      const created = await apiFetch<{ story: OwnerStory }>('/api/stories', {
        method: 'POST',
        body: JSON.stringify({
          mediaUrl: presign.publicUrl,
          mediaType,
          caption: caption.trim(),
          audience,
        }),
      });

      if (saveToGallery) {
        const localUrl = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = localUrl;
        a.download = file.name || `swaya-story.${mediaType === 'video' ? 'mp4' : 'jpg'}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(localUrl);
      }

      setProgress(100);
      onCreated(created.story);
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: 'Story shared', variant: 'success' }));
      resetForm();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share story');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) resetForm();
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-[380px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--sw-border)] px-4 py-3">
            <Dialog.Title className="text-sm font-semibold">New story</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-3">
            {error && (
              <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {error}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {/* 9:16 Story Canvas */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`relative mx-auto aspect-[9/15] max-h-[420px] w-full overflow-hidden rounded-xl bg-zinc-950 transition-colors ${
                dragging ? 'ring-2 ring-[var(--sw-accent)]' : 'border border-[var(--sw-border)]'
              }`}
            >
              {previewUrl ? (
                <>
                  {mediaType === 'video' ? (
                    <video
                      src={previewUrl}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt="Story preview"
                      className="h-full w-full object-cover"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute start-3 top-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-sm hover:bg-black/80"
                  >
                    Replace
                  </button>

                  {/* On-canvas caption input */}
                  <div className="absolute inset-x-3 bottom-3">
                    <input
                      type="text"
                      maxLength={300}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      placeholder="Add a caption..."
                      className="w-full rounded-full bg-black/55 px-4 py-2 text-xs text-white placeholder:text-white/70 backdrop-blur-md outline-none focus:bg-black/75"
                    />
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <Upload className="h-6 w-6 text-zinc-400" />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition-transform hover:scale-[1.02] active:scale-95"
                  >
                    Choose photo or video
                  </button>
                  <p className="text-[11px] text-zinc-500">or drop a file here</p>
                </div>
              )}
            </div>

            {submitting && (
              <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--sw-bg-elevated)]">
                <div
                  className="h-full bg-[var(--sw-accent)] transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAudience((a) => (a === 'everyone' ? 'close_friends' : 'everyone'))}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    audience === 'close_friends'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                      : 'bg-[var(--sw-bg-elevated)] text-[var(--sw-text-secondary)]'
                  }`}
                >
                  {audience === 'close_friends' ? 'Close Friends' : 'Your Story'}
                </button>
              </div>
              <button
                type="submit"
                disabled={submitting || !file}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sw-accent)] px-5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-40"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{submitting ? 'Sharing...' : 'Share'}</span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
