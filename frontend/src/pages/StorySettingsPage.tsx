import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { ArrowLeft, ChevronRight, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { addToast } from '@/store/uiSlice';
import { UserPickerModal, type PickerUser } from '@/components/settings/UserPickerModal';
import type { AppDispatch } from '@/store';

export interface StorySettingsState {
  hiddenFromUserIds: string[];
  closeFriendsUserIds: string[];
  hiddenFromUsers: PickerUser[];
  closeFriendsUsers: PickerUser[];
  allowMessageReplies: 'followers' | 'mutuals' | 'off';
  allowComments: 'everyone' | 'followers' | 'mutuals' | 'off';
  saveToGallery: boolean;
  saveToArchive: boolean;
  allowStoryReshare: boolean;
  allowMessageShare: boolean;
}

function formatPeopleCount(n: number): string {
  return n === 1 ? '1 person' : `${n} people`;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
      checked ? 'bg-[var(--sw-accent)]' : 'bg-zinc-600'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

export const StorySettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const [settings, setSettings] = useState<StorySettingsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [pickerMode, setPickerMode] = useState<'hidden' | 'close_friends' | null>(null);

  useEffect(() => {
    let cancelled = false;
    void apiFetch<{ settings: StorySettingsState }>('/api/stories/settings')
      .then((res) => {
        if (!cancelled) setSettings(res.settings);
      })
      .catch((err: Error) => {
        if (!cancelled) {
          dispatch(addToast({ message: err.message || 'Could not load story settings', variant: 'error' }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const updateSettings = async (patch: Partial<StorySettingsState>) => {
    if (!settings) return;
    const prev = settings;
    setSettings({ ...settings, ...patch });
    try {
      const res = await apiFetch<{ settings: StorySettingsState }>('/api/stories/settings', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setSettings(res.settings);
    } catch (err) {
      setSettings(prev);
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to save story settings',
          variant: 'error',
        })
      );
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--sw-text-muted)]" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-[var(--sw-like)]">
        Unable to load story settings.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-20 pt-5">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--sw-surface-hover)]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-bold font-display">Story settings</h1>
      </div>

      <div className="divide-y divide-[var(--sw-border)] rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)]">
        {/* A. Viewing */}
        <section className="space-y-5 p-5">
          <h2 className="text-sm font-semibold text-[var(--sw-text)]">Viewing</h2>

          <button
            type="button"
            onClick={() => setPickerMode('hidden')}
            className="flex w-full items-center justify-between gap-4 text-start group"
          >
            <div>
              <p className="text-sm font-medium">Hide story from</p>
              <p className="mt-0.5 text-sm text-[var(--sw-text-secondary)]">
                {formatPeopleCount(settings.hiddenFromUserIds.length)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                Hide your story and live videos from specific people.
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sw-text-muted)] group-hover:text-[var(--sw-text)]" />
          </button>

          <button
            type="button"
            onClick={() => setPickerMode('close_friends')}
            className="flex w-full items-center justify-between gap-4 text-start group"
          >
            <div>
              <p className="text-sm font-medium">Close friends</p>
              <p className="mt-0.5 text-sm text-[var(--sw-text-secondary)]">
                {formatPeopleCount(settings.closeFriendsUserIds.length)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                Share your story only with specific people.
              </p>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[var(--sw-text-muted)] group-hover:text-[var(--sw-text)]" />
          </button>
        </section>

        {/* B. Replying */}
        <section className="space-y-3 p-5">
          <h2 className="text-sm font-semibold text-[var(--sw-text)]">Replying</h2>
          <div>
            <p className="text-sm font-medium">Allow message replies</p>
            <p className="mt-0.5 text-xs text-[var(--sw-text-muted)]">
              Choose who can reply to your story.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            {(
              [
                { value: 'followers', label: 'Your followers' },
                { value: 'mutuals', label: 'Followers you follow back' },
                { value: 'off', label: 'Off' },
              ] as const
            ).map((opt) => {
              const selected = settings.allowMessageReplies === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void updateSettings({ allowMessageReplies: opt.value })}
                  className="flex w-full items-center justify-between py-1 text-start text-sm"
                >
                  <span>{opt.label}</span>
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      selected ? 'border-white' : 'border-zinc-500'
                    }`}
                  >
                    {selected && <span className="h-2.5 w-2.5 rounded-full bg-white" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* C. Commenting & Saving */}
        <section className="space-y-5 p-5">
          <h2 className="text-sm font-semibold text-[var(--sw-text)]">Commenting</h2>

          <div>
            <p className="text-sm font-medium">Allow comments</p>
            <p className="mt-0.5 text-xs text-[var(--sw-text-muted)]">
              Choose who can leave comments on your story.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(
                [
                  { value: 'everyone', label: 'Everyone' },
                  { value: 'followers', label: 'Followers' },
                  { value: 'mutuals', label: 'Mutuals' },
                  { value: 'off', label: 'Off' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void updateSettings({ allowComments: opt.value })}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    settings.allowComments === opt.value
                      ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                      : 'border-[var(--sw-border)] text-[var(--sw-text-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Save story to Gallery</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                Automatically save your story to your device&apos;s gallery.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.saveToGallery}
              onChange={(next) => void updateSettings({ saveToGallery: next })}
              ariaLabel="Save story to Gallery"
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Save story to archive</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                Automatically save photos and videos to your SWAYA archive after 24 hours.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.saveToArchive}
              onChange={(next) => void updateSettings({ saveToArchive: next })}
              ariaLabel="Save story to archive"
            />
          </div>
        </section>

        {/* D. Sharing */}
        <section className="space-y-5 p-5">
          <h2 className="text-sm font-semibold text-[var(--sw-text)]">Sharing</h2>

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Allow others to share your story</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                Let people you @mention share your story to their story or create with it.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.allowStoryReshare}
              onChange={(next) => void updateSettings({ allowStoryReshare: next })}
              ariaLabel="Allow others to share your story"
            />
          </div>

          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Allow sharing to messages</p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                Let your followers share photos and videos from your story in a message. Only your
                followers can see what&apos;s shared.
              </p>
            </div>
            <ToggleSwitch
              checked={settings.allowMessageShare}
              onChange={(next) => void updateSettings({ allowMessageShare: next })}
              ariaLabel="Allow sharing to messages"
            />
          </div>
        </section>
      </div>

      <UserPickerModal
        open={pickerMode !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPickerMode(null);
        }}
        title={pickerMode === 'hidden' ? 'Hide story from' : 'Close friends'}
        subtitle={
          pickerMode === 'hidden'
            ? 'People selected here will not see your stories.'
            : 'Share your story exclusively with your Close Friends list.'
        }
        initialSelected={
          pickerMode === 'hidden' ? settings.hiddenFromUsers : settings.closeFriendsUsers
        }
        onSave={async (ids) => {
          if (pickerMode === 'hidden') {
            await updateSettings({ hiddenFromUserIds: ids });
          } else if (pickerMode === 'close_friends') {
            await updateSettings({ closeFriendsUserIds: ids });
          }
        }}
      />
    </div>
  );
};
export default StorySettingsPage;
