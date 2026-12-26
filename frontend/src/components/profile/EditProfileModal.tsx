import React, { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Camera, Loader2, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { apolloClient } from '@/graphql/apolloClient';
import { apiFetch } from '@/lib/apiClient';
import { addToast, setCurrentUser } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';
import type { UserSummary } from '@/types/social';

interface EditProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserSummary;
  onSaved: (updated: UserSummary) => void;
}

const USERNAME_REGEX = /^(?!.*\.\.)(?!\.)[a-z0-9._]{3,30}(?<!\.)$/;

function compressImageToBlob(file: File, maxDim: number): Promise<{ blob: Blob; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize image canvas'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Image compression failed'));
              return;
            }
            resolve({ blob, previewUrl: URL.createObjectURL(blob) });
          },
          'image/jpeg',
          0.85
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

async function uploadImageViaPresign(
  blob: Blob,
  fileName: string,
  purpose: 'avatar' | 'cover'
): Promise<string> {
  const presign = await apiFetch<{
    uploadUrl: string;
    publicUrl: string;
    mode: 's3' | 'mock';
  }>('/api/media/presign', {
    method: 'POST',
    body: JSON.stringify({
      fileName,
      contentType: 'image/jpeg',
      fileSize: blob.size,
      purpose,
    }),
  });

  if (presign.mode === 'mock') {
    throw new Error(
      'Supabase Storage keys (S3_*) are not configured in backend/.env yet. Add them to upload profile images to CDN.'
    );
  }

  const uploadRes = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob,
  });
  if (!uploadRes.ok) {
    throw new Error(`Storage upload failed (${uploadRes.status})`);
  }
  return presign.publicUrl;
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  open,
  onOpenChange,
  user,
  onSaved,
}) => {
  const dispatch = useDispatch<AppDispatch>();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState(user.fullName);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [coverUrl, setCoverUrl] = useState(user.coverUrl ?? '');
  const [uploadingTarget, setUploadingTarget] = useState<'avatar' | 'cover' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePickImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingTarget(target);
    setError(null);
    try {
      const { blob, previewUrl } = await compressImageToBlob(
        file,
        target === 'avatar' ? 400 : 1200
      );
      if (target === 'avatar') setAvatarUrl(previewUrl);
      else setCoverUrl(previewUrl);

      const cdnUrl = await uploadImageViaPresign(blob, file.name || `${target}.jpg`, target);
      if (target === 'avatar') setAvatarUrl(cdnUrl);
      else setCoverUrl(cdnUrl);
      URL.revokeObjectURL(previewUrl);
    } catch (err) {
      if (target === 'avatar') setAvatarUrl(user.avatarUrl);
      else setCoverUrl(user.coverUrl ?? '');
      setError(err instanceof Error ? err.message : 'Could not upload image');
    } finally {
      setUploadingTarget(null);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanName) {
      setError('Full name is required.');
      return;
    }
    if (!USERNAME_REGEX.test(cleanUsername)) {
      setError('Username must be 3–30 chars (letters, numbers, . or _ only, no @).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: UserSummary }>('/api/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: cleanName,
          username: cleanUsername,
          bio: bio.trim(),
          avatarUrl: avatarUrl.trim(),
          coverUrl: coverUrl.trim(),
        }),
      });
      onSaved(res.user);
      dispatch(setCurrentUser(res.user));
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: 'Profile updated', variant: 'success' }));
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--sw-border)] bg-[var(--sw-surface)] px-5 py-3.5">
            <Dialog.Title className="text-base font-bold font-display">Edit profile</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--sw-bg-elevated)] text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <form onSubmit={handleSave} className="space-y-5 p-5">
            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                {error}
              </div>
            )}

            {/* Profile Picture (Facebook-style section) */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Profile picture</h3>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="text-xs font-semibold text-[var(--sw-accent)] hover:underline"
                >
                  Edit
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePickImage(e, 'avatar')}
                />
              </div>
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="group relative h-24 w-24 overflow-hidden rounded-full border-2 border-[var(--sw-border)]"
                >
                  <img src={avatarUrl} alt={username} className="h-full w-full object-cover" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
                    <Camera className="h-5 w-5 text-white" />
                  </span>
                </button>
              </div>
            </div>

            {/* Cover Photo (Facebook-style section) */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Cover photo</h3>
                <div className="flex items-center gap-3">
                  {coverUrl && (
                    <button
                      type="button"
                      onClick={() => setCoverUrl('')}
                      className="text-xs font-medium text-[var(--sw-text-muted)] hover:text-red-400"
                    >
                      Remove
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="text-xs font-semibold text-[var(--sw-accent)] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePickImage(e, 'cover')}
                />
              </div>
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="group relative mt-2.5 h-28 w-full overflow-hidden rounded-xl border border-[var(--sw-border)]"
              >
                {coverUrl ? (
                  <img src={coverUrl} alt="Cover" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full story-ring-gradient opacity-80" />
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-3 py-1.5 text-xs font-semibold text-white">
                    <Camera className="h-3.5 w-3.5" />
                    Change cover
                  </span>
                </span>
              </button>
            </div>

            {/* Details: Name & Username */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold">Details</h3>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sw-text-secondary)]">
                  Full name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sw-text-secondary)]">
                  Username
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5 text-sm text-[var(--sw-text-muted)]">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 30))
                    }
                    className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2 ps-8 pe-3.5 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                </div>
              </div>
            </div>

            {/* Bio (Facebook-style section) */}
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Bio</h3>
                <span className="text-[11px] text-[var(--sw-text-muted)]">{bio.length}/160</span>
              </div>
              <textarea
                rows={3}
                maxLength={160}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Describe who you are..."
                className="mt-2 w-full resize-none rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--sw-accent)]"
              />
            </div>

            <div className="flex justify-end gap-2.5 border-t border-[var(--sw-border)] pt-4">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-xl border border-[var(--sw-border)] px-4 py-2 text-xs font-semibold hover:bg-[var(--sw-surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingTarget !== null}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--sw-accent)] px-5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {(saving || uploadingTarget !== null) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {uploadingTarget
                    ? `Uploading ${uploadingTarget}...`
                    : saving
                      ? 'Saving...'
                      : 'Save changes'}
                </span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
