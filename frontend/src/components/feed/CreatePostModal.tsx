import React, { useCallback, useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import Cropper, { type Area } from 'react-easy-crop';
import imageCompression from 'browser-image-compression';
import { useMutation } from '@apollo/client';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ImageSquare, Play, X } from '@phosphor-icons/react';
import { Loader2, MapPin, Navigation, Search } from 'lucide-react';
import { CREATE_POST, GET_FEED } from '@/graphql/operations';
import { addToast, upsertUpload } from '@/store/uiSlice';
import { apiFetch } from '@/lib/apiClient';
import type { AppDispatch } from '@/store';

const ASPECT_RATIOS = [
  { label: '1:1', value: 1 },
  { label: '4:5', value: 4 / 5 },
  { label: '9:16', value: 9 / 16 },
  { label: '16:9', value: 16 / 9 },
];

export const CreatePostModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState('swaya-upload.jpg');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [aspect, setAspect] = useState(4 / 5);
  const [, setCroppedArea] = useState<Area | null>(null);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [locationQuery, setLocationQuery] = useState('');
  const [locationResults, setLocationResults] = useState<Array<{ name: string; subtitle: string }>>([]);
  const [currentDetectedLocation, setCurrentDetectedLocation] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = locationQuery.trim();
    if (q.length < 2) {
      setLocationResults([]);
      return;
    }
    let cancelled = false;
    setSearchingLocation(true);
    const timer = window.setTimeout(() => {
      fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(q)}`
      )
        .then((r) => r.json())
        .then((items: Array<{ display_name?: string; name?: string; address?: Record<string, string> }>) => {
          if (cancelled || !Array.isArray(items)) return;
          setLocationResults(
            items.map((item) => {
              const addr = item.address ?? {};
              const title =
                item.name ||
                addr.suburb ||
                addr.neighbourhood ||
                addr.city ||
                addr.town ||
                item.display_name?.split(',')[0] ||
                q;
              const cityPart = addr.city || addr.town || addr.state || addr.country || '';
              const subtitle = [cityPart, addr.country].filter(Boolean).join(', ');
              return { name: title, subtitle: subtitle || item.display_name || '' };
            })
          );
        })
        .catch(() => {
          if (!cancelled) setLocationResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingLocation(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [locationQuery]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      dispatch(addToast({ message: 'Geolocation is not supported in this browser', variant: 'error' }));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          const data = (await res.json()) as {
            name?: string;
            address?: Record<string, string>;
            display_name?: string;
          };
          const addr = data.address ?? {};
          const place =
            addr.neighbourhood ||
            addr.suburb ||
            addr.city ||
            addr.town ||
            addr.village ||
            data.name;
          const region = addr.city && addr.city !== place ? addr.city : addr.state || addr.country;
          const formatted = [place, region].filter(Boolean).join(', ') || `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;
          setCurrentDetectedLocation(formatted);
          setLocation(formatted);
          setLocationQuery('');
        } catch {
          const fallback = `${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)}`;
          setCurrentDetectedLocation(fallback);
          setLocation(fallback);
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        dispatch(
          addToast({
            message: 'Location permission denied. You can search or type a location manually.',
            variant: 'info',
          })
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const [createPost] = useMutation(CREATE_POST, {
    refetchQueries: [{ query: GET_FEED, variables: { offset: 0, limit: 10 } }],
  });

  const loadFile = (file: File) => {
    setFileName(file.name);
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => setImageSrc(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      loadFile(file);
    }
  };

  const onCropComplete = useCallback((_: Area, croppedPixels: Area) => {
    setCroppedArea(croppedPixels);
  }, []);

  const handlePublish = async () => {
    if (!imageSrc) return;
    setSubmitting(true);
    const jobId = `up-${Date.now()}`;

    try {
      dispatch(upsertUpload({ id: jobId, fileName, progress: 15, status: 'compressing' }));

      let compressedFile: File | Blob | null = selectedFile;
      if (selectedFile && selectedFile.type.startsWith('image/')) {
        compressedFile = await imageCompression(selectedFile, {
          maxSizeMB: 1.2,
          maxWidthOrHeight: 1440,
          useWebWorker: true,
        });
      }

      dispatch(upsertUpload({ id: jobId, fileName, progress: 45, status: 'uploading' }));

      let finalMediaUrl = imageSrc;
      if (import.meta.env.VITE_USE_MOCKS !== 'true') {
        try {
          const presign = await apiFetch<{
            objectKey: string;
            uploadUrl: string;
            publicUrl: string;
            mode: 's3' | 'mock';
          }>('/api/media/presign', {
            method: 'POST',
            body: JSON.stringify({
              fileName,
              contentType: selectedFile?.type || 'image/jpeg',
            }),
          });

          if (presign.mode === 's3' && compressedFile) {
            await fetch(presign.uploadUrl, {
              method: 'PUT',
              body: compressedFile,
              headers: { 'Content-Type': selectedFile?.type || 'image/jpeg' },
            });
            finalMediaUrl = presign.publicUrl;
          }
        } catch {
          // Continue with local preview URL if presign is unavailable
        }
      }

      dispatch(upsertUpload({ id: jobId, fileName, progress: 100, status: 'done' }));

      await createPost({
        variables: {
          caption,
          mediaUrl: finalMediaUrl,
          aspectRatio: aspect,
          location: location.trim() || undefined,
        },
      });

      dispatch(addToast({ message: 'Post published!', variant: 'success' }));
      onClose();
    } catch {
      dispatch(upsertUpload({ id: jobId, fileName, progress: 0, status: 'error' }));
      dispatch(addToast({ message: 'Upload failed. Please try again.', variant: 'error' }));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs" />
        <Dialog.Content
          aria-describedby={undefined}
          className={`fixed inset-x-4 top-1/2 z-50 mx-auto -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl transition-all focus:outline-none ${
            imageSrc ? 'max-w-3xl' : 'max-w-lg'
          }`}
        >
          {/* Top Header */}
          <div className="relative flex h-11 items-center justify-between border-b border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] px-4">
            {imageSrc ? (
              <button
                type="button"
                onClick={() => {
                  setImageSrc(null);
                  setSelectedFile(null);
                }}
                aria-label="Back to file selection"
                className="text-[var(--sw-text)] hover:opacity-75"
              >
                <ArrowLeft size={20} weight="regular" />
              </button>
            ) : (
              <span className="w-5" />
            )}

            <Dialog.Title className="text-sm font-semibold text-[var(--sw-text)]">
              {t('create.title')}
            </Dialog.Title>

            {imageSrc ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handlePublish()}
                className="text-sm font-semibold text-[var(--sw-accent)] hover:opacity-80 disabled:opacity-40"
              >
                {submitting ? t('create.uploading') : t('create.share')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close create post"
                className="text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
              >
                <X size={18} weight="regular" />
              </button>
            )}
          </div>

          {/* Dropzone or Cropper */}
          {!imageSrc ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex h-[430px] flex-col items-center justify-center gap-4 p-8 text-center transition-colors ${
                isDragging ? 'bg-[var(--sw-accent)]/10' : 'bg-[var(--sw-surface)]'
              }`}
            >
              {/* Overlapping Photo + Video Outline Icon with softer rounded corners */}
              <div className="relative flex h-20 w-24 items-center justify-center text-[var(--sw-text)]">
                <ImageSquare
                  size={54}
                  weight="light"
                  className="-translate-x-3 -translate-y-1.5 -rotate-6 text-[var(--sw-text)]"
                />
                <div className="absolute translate-x-4 translate-y-2 flex h-12 w-12 rotate-6 items-center justify-center rounded-2xl border-2 border-[var(--sw-text)] bg-[var(--sw-surface)]">
                  <Play size={18} weight="regular" />
                </div>
              </div>

              <p className="text-lg font-normal text-[var(--sw-text)]">
                Drag photos and videos here
              </p>

              <label className="cursor-pointer rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-sm font-semibold text-[var(--sw-accent-ink)] transition-colors hover:bg-[var(--sw-accent-hover)]">
                Select from computer
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="relative h-96 bg-black">
                <Cropper
                  image={imageSrc}
                  crop={crop}
                  zoom={zoom}
                  aspect={aspect}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={onCropComplete}
                />
              </div>
              <div className="flex flex-col justify-between bg-[var(--sw-surface)] p-4">
                <div>
                  <label className="text-xs font-semibold text-[var(--sw-text-secondary)]">
                    {t('create.aspectRatio')}
                  </label>
                  <div className="mt-2 flex gap-2">
                    {ASPECT_RATIOS.map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        onClick={() => setAspect(r.value)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          aspect === r.value
                            ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                            : 'border-[var(--sw-border)] text-[var(--sw-text-secondary)]'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={4}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder={t('create.captionPlaceholder')}
                    className="mt-4 w-full resize-none rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] p-3 text-sm text-[var(--sw-text)] outline-none focus:border-[var(--sw-accent)]"
                  />

                  {/* Instagram-style Add Location */}
                  <div className="mt-4 space-y-2.5 border-t border-[var(--sw-border)] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--sw-text)]">
                        <MapPin className="h-3.5 w-3.5 text-[var(--sw-accent)]" />
                        Add location
                      </span>
                      {location && (
                        <button
                          type="button"
                          onClick={() => setLocation('')}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--sw-accent)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--sw-accent)]"
                        >
                          <span className="max-w-[160px] truncate">{location}</span>
                          <X size={11} weight="bold" />
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sw-text-muted)]" />
                      <input
                        type="text"
                        value={locationQuery}
                        onChange={(e) => setLocationQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && locationQuery.trim()) {
                            e.preventDefault();
                            setLocation(locationQuery.trim());
                            setLocationQuery('');
                          }
                        }}
                        placeholder="Search for a location or type manually..."
                        className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] py-2 ps-8 pe-3 text-xs text-[var(--sw-text)] outline-none focus:border-[var(--sw-accent)]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={locating}
                      onClick={handleUseCurrentLocation}
                      className="flex w-full items-center gap-2.5 rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg-elevated)]/70 px-3 py-2 text-start transition-colors hover:bg-[var(--sw-surface-hover)]"
                    >
                      {locating ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--sw-accent)]" />
                      ) : (
                        <Navigation className="h-4 w-4 shrink-0 text-[var(--sw-sky)]" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">Use current location</p>
                        <p className="truncate text-[11px] text-[var(--sw-text-muted)]">
                          {currentDetectedLocation
                            ? `Current Location: ${currentDetectedLocation}`
                            : 'Detect your live GPS location'}
                        </p>
                      </div>
                    </button>

                    {(locationQuery.trim().length > 0 || searchingLocation || locationResults.length > 0) && (
                      <div className="max-h-32 overflow-y-auto rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg-elevated)] divide-y divide-[var(--sw-border-subtle)]">
                        {locationQuery.trim() && (
                          <button
                            type="button"
                            onClick={() => {
                              setLocation(locationQuery.trim());
                              setLocationQuery('');
                            }}
                            className="flex w-full items-center gap-2 px-3 py-2 text-start text-xs hover:bg-[var(--sw-surface-hover)]"
                          >
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--sw-accent)]" />
                            <span className="truncate">
                              Set manual location: <strong>{locationQuery.trim()}</strong>
                            </span>
                          </button>
                        )}
                        {searchingLocation && (
                          <div className="flex items-center justify-center py-2.5 text-xs text-[var(--sw-text-muted)]">
                            <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" />
                            Searching places...
                          </div>
                        )}
                        {locationResults.map((item, idx) => (
                          <button
                            key={`${item.name}-${idx}`}
                            type="button"
                            onClick={() => {
                              const formatted = item.subtitle ? `${item.name}, ${item.subtitle}` : item.name;
                              setLocation(formatted);
                              setLocationQuery('');
                            }}
                            className="flex w-full items-start gap-2 px-3 py-2 text-start hover:bg-[var(--sw-surface-hover)]"
                          >
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--sw-text-muted)]" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium">{item.name}</p>
                              <p className="truncate text-[10px] text-[var(--sw-text-muted)]">{item.subtitle}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
