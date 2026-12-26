import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import { useDispatch } from 'react-redux';
import {
  AtSign,
  Ban,
  Bell,
  Camera,
  ChevronRight,
  EyeOff,
  Film,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquareOff,
  Repeat2,
  Settings as SettingsIcon,
  Share2,
  Shield,
  ShieldAlert,
  Sparkles,
  Star,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, setStoredToken } from '@/lib/apiClient';
import { addToast, setCurrentUser } from '@/store/uiSlice';
import { UserPickerModal, type PickerUser } from '@/components/settings/UserPickerModal';
import { PasswordInput } from '@/components/ui/PasswordInput';
import type { AppDispatch } from '@/store';

interface FullSettings {
  profile: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    bio: string;
    website: string;
    pronouns: string;
    avatarUrl: string;
    coverUrl: string;
    isVerified: boolean;
  };
  account: {
    phone: string;
    dateOfBirth: string;
    crossProfileEnabled: boolean;
    twoFactorEnabled: boolean;
    activeSessions: number;
  };
  notifications: Record<string, boolean>;
  privacy: {
    isPrivate: boolean;
    blockedUserIds: string[];
    blockedUsers: PickerUser[];
    restrictedUserIds: string[];
    restrictedUsers: PickerUser[];
    closeFriendsUserIds: string[];
    closeFriendsUsers: PickerUser[];
    liveEnabled: boolean;
    shareLocationHistory: boolean;
  };
  interactions: {
    messageRequestsFrom: 'everyone' | 'followers' | 'off';
    groupChatAddFrom: 'everyone' | 'followers';
    allowMessageReplies: 'followers' | 'mutuals' | 'off';
    allowTagsFrom: 'everyone' | 'following' | 'no_one';
    manuallyApproveTags: boolean;
    allowMentionsFrom: 'everyone' | 'following' | 'no_one';
    allowCommentsFrom: 'everyone' | 'following' | 'followers' | 'mutuals';
    blockedCommentUserIds: string[];
    blockedCommentUsers: PickerUser[];
    allowPostReshare: boolean;
    allowMessageShare: boolean;
    allowReelDownload: boolean;
    hideOffensiveComments: boolean;
    hideOffensiveMessages: boolean;
    customHiddenWords: string[];
  };
}

type SectionId =
  | 'account'
  | 'edit-profile'
  | 'notifications'
  | 'privacy'
  | 'close-friends'
  | 'blocked'
  | 'story'
  | 'messages'
  | 'tags-mentions'
  | 'comments'
  | 'sharing'
  | 'restricted'
  | 'hidden-words';

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{ id: SectionId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    title: 'General',
    items: [
      { id: 'edit-profile', label: 'Edit profile', icon: UserCog },
      { id: 'notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    title: 'Who can see your content',
    items: [
      { id: 'privacy', label: 'Profile privacy', icon: Lock },
      { id: 'close-friends', label: 'Close Friends', icon: Star },
      { id: 'blocked', label: 'Blocked', icon: Ban },
      { id: 'story', label: 'Story, live and location', icon: Sparkles },
    ],
  },
  {
    title: 'How others can interact with you',
    items: [
      { id: 'messages', label: 'Messages and story replies', icon: MessageCircle },
      { id: 'tags-mentions', label: 'Tags and mentions', icon: AtSign },
      { id: 'comments', label: 'Comments', icon: MessageSquareOff },
      { id: 'sharing', label: 'Sharing', icon: Share2 },
      { id: 'restricted', label: 'Restricted', icon: ShieldAlert },
      { id: 'hidden-words', label: 'Hidden Words', icon: EyeOff },
    ],
  },
];

const Toggle: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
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

export const SettingsPage: React.FC = () => {
  const { section } = useParams<{ section?: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const activeSection = (section as SectionId) || 'edit-profile';

  const [data, setData] = useState<FullSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form drafts
  const [profileDraft, setProfileDraft] = useState({
    fullName: '',
    username: '',
    email: '',
    bio: '',
    website: '',
    pronouns: '',
    avatarUrl: '',
    coverUrl: '',
  });
  const [accountDraft, setAccountDraft] = useState({ phone: '', dateOfBirth: '' });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newHiddenWord, setNewHiddenWord] = useState('');

  // Pickers & Confirmations
  const [pickerMode, setPickerMode] = useState<
    'close-friends' | 'blocked' | 'restricted' | 'blocked-comments' | null
  >(null);
  const [confirmPublicOpen, setConfirmPublicOpen] = useState(false);
  const [confirmPrivateOpen, setConfirmPrivateOpen] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    void apiFetch<{ settings: FullSettings }>('/api/settings')
      .then((res) => {
        if (cancelled) return;
        setData(res.settings);
        setProfileDraft({
          fullName: res.settings.profile.fullName,
          username: res.settings.profile.username,
          email: res.settings.profile.email,
          bio: res.settings.profile.bio,
          website: res.settings.profile.website,
          pronouns: res.settings.profile.pronouns,
          avatarUrl: res.settings.profile.avatarUrl,
          coverUrl: res.settings.profile.coverUrl,
        });
        setAccountDraft({
          phone: res.settings.account.phone,
          dateOfBirth: res.settings.account.dateOfBirth,
        });
      })
      .catch((err: Error) => {
        if (!cancelled) {
          dispatch(addToast({ message: err.message || 'Could not load settings', variant: 'error' }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch]);

  const patchSettings = async (payload: Record<string, unknown>, msg = 'Settings saved') => {
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: FullSettings }>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setData(res.settings);
      dispatch(setCurrentUser(res.settings.profile));
      dispatch(addToast({ message: msg, variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to save settings',
          variant: 'error',
        })
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>, target: 'avatar' | 'cover') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSaving(true);
    try {
      const presign = await apiFetch<{ uploadUrl: string; publicUrl: string; mode: 's3' | 'mock' }>(
        '/api/media/presign',
        {
          method: 'POST',
          body: JSON.stringify({
            fileName: file.name,
            contentType: file.type || 'image/jpeg',
            fileSize: file.size,
            purpose: target,
          }),
        }
      );
      if (presign.mode === 'mock') {
        throw new Error('Configure Supabase S3_* keys in backend/.env to upload images.');
      }
      const putRes = await fetch(presign.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      if (!putRes.ok) throw new Error('Upload failed');
      const nextDraft =
        target === 'avatar'
          ? { ...profileDraft, avatarUrl: presign.publicUrl }
          : { ...profileDraft, coverUrl: presign.publicUrl };
      setProfileDraft(nextDraft);
      await patchSettings({ profile: nextDraft }, 'Photo updated');
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not upload photo',
          variant: 'error',
        })
      );
    } finally {
      setSaving(false);
      e.target.value = '';
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 6) {
      dispatch(addToast({ message: 'Enter current password and a 6+ char new password', variant: 'error' }));
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ token: string }>('/api/settings/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setStoredToken(res.token);
      setCurrentPassword('');
      setNewPassword('');
      dispatch(addToast({ message: 'Password updated & old sessions revoked', variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Password update failed',
          variant: 'error',
        })
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (userId: string) => {
    try {
      const res = await apiFetch<{ settings: FullSettings }>(`/api/settings/block/${userId}`, {
        method: 'DELETE',
      });
      setData(res.settings);
      dispatch(addToast({ message: 'User unblocked', variant: 'info' }));
    } catch {
      dispatch(addToast({ message: 'Could not unblock user', variant: 'error' }));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--sw-text-muted)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-[var(--sw-like)]">
        Unable to load settings.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[270px_1fr]">
        {/* Left Settings Sidebar */}
        <aside className="space-y-4">
          {/* Swaya Account Card */}
          <button
            type="button"
            onClick={() => navigate('/settings/account')}
            className={`w-full rounded-2xl border p-4 text-start transition-colors ${
              activeSection === 'account'
                ? 'border-[var(--sw-accent)] bg-[var(--sw-surface)]'
                : 'border-[var(--sw-border)] bg-[var(--sw-surface)] hover:bg-[var(--sw-surface-hover)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold">
                <Shield className="h-4 w-4 text-[var(--sw-accent)]" />
                Swaya Account
              </span>
              <ChevronRight className="h-4 w-4 text-[var(--sw-text-muted)]" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--sw-text-muted)]">
              Password, security, personal details, cross-profile experience
            </p>
          </button>

          {/* Settings Navigation Groups */}
          <div className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-2 space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--sw-text-muted)]">
                  {group.title}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(`/settings/${item.id}`)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-start text-[13px] transition-colors ${
                          active
                            ? 'bg-[var(--sw-surface-hover)] font-semibold text-[var(--sw-text)]'
                            : 'text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]/60 hover:text-[var(--sw-text)]'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Right Active Setting Panel */}
        <section className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-6">
          {activeSection === 'account' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-lg font-bold">Swaya Account</h1>
                <p className="text-xs text-[var(--sw-text-muted)]">
                  Password, security, personal details &amp; cross-profile experience
                </p>
              </div>

              {/* Password & Security */}
              <form onSubmit={handleChangePassword} className="space-y-3 border-t border-[var(--sw-border)] pt-5">
                <h2 className="text-sm font-semibold">Password &amp; Security</h2>
                <p className="text-xs text-[var(--sw-text-muted)]">
                  Active sessions: {data.account.activeSessions}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PasswordInput
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    inputClassName="rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2 ps-3.5 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                  <PasswordInput
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (6+ chars)"
                    inputClassName="rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2 ps-3.5 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Change password
                </button>
              </form>

              <div className="flex items-center justify-between border-t border-[var(--sw-border)] pt-5">
                <div>
                  <p className="text-sm font-medium">Two-factor authentication (2FA)</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    Add an extra layer of security when signing in.
                  </p>
                </div>
                <Toggle
                  checked={data.account.twoFactorEnabled}
                  onChange={(v) => void patchSettings({ account: { twoFactorEnabled: v } })}
                  label="Two-factor authentication"
                />
              </div>

              {/* Personal Details */}
              <div className="space-y-3 border-t border-[var(--sw-border)] pt-5">
                <h2 className="text-sm font-semibold">Personal Details</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Email</label>
                    <input
                      type="email"
                      value={profileDraft.email}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, email: e.target.value }))}
                      className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Phone</label>
                    <input
                      type="tel"
                      value={accountDraft.phone}
                      onChange={(e) => setAccountDraft((a) => ({ ...a, phone: e.target.value }))}
                      placeholder="+1 555 0100"
                      className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Date of birth</label>
                    <input
                      type="date"
                      value={accountDraft.dateOfBirth}
                      onChange={(e) => setAccountDraft((a) => ({ ...a, dateOfBirth: e.target.value }))}
                      className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void patchSettings({
                      profile: { email: profileDraft.email },
                      account: accountDraft,
                    })
                  }
                  className="rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Save personal details
                </button>
              </div>

              {/* Cross-profile experience */}
              <div className="flex items-center justify-between border-t border-[var(--sw-border)] pt-5">
                <div>
                  <p className="text-sm font-medium">Cross-profile experience</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    Sync login and sharing preferences across linked Swaya profiles.
                  </p>
                </div>
                <Toggle
                  checked={data.account.crossProfileEnabled}
                  onChange={(v) => void patchSettings({ account: { crossProfileEnabled: v } })}
                  label="Cross-profile experience"
                />
              </div>
            </div>
          )}

          {activeSection === 'edit-profile' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Edit profile</h1>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadImage(e, 'avatar')}
              />
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleUploadImage(e, 'cover')}
              />

              <div className="flex items-center justify-between rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4">
                <div className="flex items-center gap-3">
                  <img
                    src={profileDraft.avatarUrl}
                    alt={profileDraft.username}
                    className="h-14 w-14 rounded-full object-cover"
                  />
                  <div>
                    <p className="text-sm font-semibold">{profileDraft.username}</p>
                    <p className="text-xs text-[var(--sw-text-muted)]">{profileDraft.fullName}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sw-accent)] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Change photo
                  </button>
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="rounded-xl border border-[var(--sw-border)] px-3 py-1.5 text-xs font-semibold"
                  >
                    Cover
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Full name</label>
                  <input
                    type="text"
                    value={profileDraft.fullName}
                    onChange={(e) => setProfileDraft((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Username</label>
                  <input
                    type="text"
                    value={profileDraft.username}
                    onChange={(e) =>
                      setProfileDraft((p) => ({
                        ...p,
                        username: e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''),
                      }))
                    }
                    className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Website</label>
                  <input
                    type="url"
                    value={profileDraft.website}
                    onChange={(e) => setProfileDraft((p) => ({ ...p, website: e.target.value }))}
                    placeholder="https://example.com"
                    className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Pronouns</label>
                  <input
                    type="text"
                    value={profileDraft.pronouns}
                    onChange={(e) => setProfileDraft((p) => ({ ...p, pronouns: e.target.value }))}
                    placeholder="he/him, she/her, they/them"
                    className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--sw-text-muted)]">Bio</label>
                <textarea
                  rows={3}
                  maxLength={160}
                  value={profileDraft.bio}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, bio: e.target.value }))}
                  className="w-full resize-none rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void patchSettings({ profile: profileDraft }, 'Profile updated')}
                className="rounded-xl bg-[var(--sw-accent)] px-5 py-2 text-xs font-semibold text-white"
              >
                {saving ? 'Saving...' : 'Submit'}
              </button>
            </div>
          )}

          {activeSection === 'notifications' && (
            <div className="space-y-4">
              <h1 className="text-lg font-bold">Notifications</h1>
              {(
                [
                  ['pauseAll', 'Pause all', 'Temporarily pause push and in-app notifications'],
                  ['likes', 'Likes', 'Notify when someone likes your post or reel'],
                  ['comments', 'Comments', 'Notify on new comments'],
                  ['commentLikes', 'Comment likes', 'Notify when someone likes your comment'],
                  ['follows', 'New followers', 'Notify when someone follows you'],
                  ['followRequests', 'Follow requests', 'Notify on pending private account requests'],
                  ['messages', 'Messages', 'Direct message notifications'],
                  ['storyReplies', 'Story replies', 'Replies to your active stories'],
                  ['mentions', 'Mentions', 'When someone @mentions you'],
                  ['tags', 'Tags', 'When someone tags you in a post'],
                  ['emailUpdates', 'Email updates', 'Product and security updates via email'],
                ] as const
              ).map(([key, label, desc]) => (
                <div key={key} className="flex items-center justify-between gap-4 border-b border-[var(--sw-border-subtle)] pb-3 last:border-b-0">
                  <div>
                    <p className="text-sm font-medium">{label}</p>
                    <p className="text-xs text-[var(--sw-text-muted)]">{desc}</p>
                  </div>
                  <Toggle
                    checked={Boolean(data.notifications[key])}
                    onChange={(v) => void patchSettings({ notifications: { [key]: v } })}
                    label={label}
                  />
                </div>
              ))}
            </div>
          )}

          {activeSection === 'privacy' && (
            <div className="space-y-4">
              <h1 className="text-lg font-bold">Profile privacy</h1>
              <div className="flex items-start justify-between gap-4 rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4">
                <div>
                  <p className="text-sm font-semibold">Private account</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
                    When your account is private, only people you approve can see your photos, videos, stories, and follower lists. New follows require approval.
                  </p>
                </div>
                <Toggle
                  checked={data.privacy.isPrivate}
                  onChange={(v) => {
                    if (!v && data.privacy.isPrivate) {
                      setConfirmPublicOpen(true);
                    } else if (v && !data.privacy.isPrivate) {
                      setConfirmPrivateOpen(true);
                    }
                  }}
                  label="Private account"
                />
              </div>
            </div>
          )}

          {activeSection === 'close-friends' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-lg font-bold">Close Friends</h1>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    {data.privacy.closeFriendsUserIds.length}{' '}
                    {data.privacy.closeFriendsUserIds.length === 1 ? 'person' : 'people'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerMode('close-friends')}
                  className="rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Manage list
                </button>
              </div>
              <div className="space-y-2">
                {data.privacy.closeFriendsUsers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--sw-text-muted)]">No Close Friends added yet.</p>
                ) : (
                  data.privacy.closeFriendsUsers.map((u) => (
                    <div key={u.id} className="flex items-center gap-3 rounded-xl bg-[var(--sw-bg)] p-2.5">
                      <img src={u.avatarUrl} alt={u.username} className="h-9 w-9 rounded-full object-cover" />
                      <div>
                        <p className="text-sm font-semibold">{u.username}</p>
                        <p className="text-xs text-[var(--sw-text-muted)]">{u.fullName}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeSection === 'blocked' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-lg font-bold">Blocked accounts</h1>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    Blocked users cannot view your profile, comment, tag, or message you.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerMode('blocked')}
                  className="rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Block someone
                </button>
              </div>
              <div className="space-y-2">
                {data.privacy.blockedUsers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--sw-text-muted)]">You haven&apos;t blocked anyone.</p>
                ) : (
                  data.privacy.blockedUsers.map((u) => (
                    <div key={u.id} className="flex items-center justify-between rounded-xl bg-[var(--sw-bg)] p-3">
                      <div className="flex items-center gap-3">
                        <img src={u.avatarUrl} alt={u.username} className="h-9 w-9 rounded-full object-cover" />
                        <div>
                          <p className="text-sm font-semibold">{u.username}</p>
                          <p className="text-xs text-[var(--sw-text-muted)]">{u.fullName}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleUnblock(u.id)}
                        className="rounded-lg border border-[var(--sw-border)] px-3 py-1 text-xs font-semibold hover:bg-[var(--sw-surface-hover)]"
                      >
                        Unblock
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeSection === 'story' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Story, live and location</h1>
              <Link
                to="/settings/stories"
                className="flex items-center justify-between rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4 hover:bg-[var(--sw-surface-hover)]"
              >
                <div>
                  <p className="text-sm font-semibold">Open full Story settings</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    Hide story from, Close Friends, replies, comments, gallery &amp; archive
                  </p>
                </div>
                <ChevronRight className="h-4 w-4" />
              </Link>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Allow live video broadcasts</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">Enable live streaming from your account.</p>
                </div>
                <Toggle
                  checked={data.privacy.liveEnabled}
                  onChange={(v) => void patchSettings({ privacy: { liveEnabled: v } })}
                  label="Allow live video"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Save location history</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">Remember recent post locations for faster tagging.</p>
                </div>
                <Toggle
                  checked={data.privacy.shareLocationHistory}
                  onChange={(v) => void patchSettings({ privacy: { shareLocationHistory: v } })}
                  label="Save location history"
                />
              </div>
            </div>
          )}

          {activeSection === 'messages' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Messages and story replies</h1>
              <div>
                <p className="text-sm font-medium">Message requests</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(['everyone', 'followers', 'off'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => void patchSettings({ interactions: { messageRequestsFrom: opt } })}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold capitalize ${
                        data.interactions.messageRequestsFrom === opt
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                          : 'border-[var(--sw-border)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium">Who can add you to group chats</p>
                <div className="mt-2 flex gap-2">
                  {(['everyone', 'followers'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => void patchSettings({ interactions: { groupChatAddFrom: opt } })}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold capitalize ${
                        data.interactions.groupChatAddFrom === opt
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                          : 'border-[var(--sw-border)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm font-medium">Story replies</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['followers', 'Your followers'],
                      ['mutuals', 'Followers you follow back'],
                      ['off', 'Off'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => void patchSettings({ interactions: { allowMessageReplies: val } })}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                        data.interactions.allowMessageReplies === val
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                          : 'border-[var(--sw-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'tags-mentions' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Tags and mentions</h1>
              <div>
                <p className="text-sm font-medium">Who can tag you</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['everyone', 'Everyone'],
                      ['following', 'People you follow'],
                      ['no_one', 'No one'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => void patchSettings({ interactions: { allowTagsFrom: val } })}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                        data.interactions.allowTagsFrom === val
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                          : 'border-[var(--sw-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Manually approve tags</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">Review tagged posts before they appear on your profile.</p>
                </div>
                <Toggle
                  checked={data.interactions.manuallyApproveTags}
                  onChange={(v) => void patchSettings({ interactions: { manuallyApproveTags: v } })}
                  label="Manually approve tags"
                />
              </div>
              <div>
                <p className="text-sm font-medium">Who can @mention you</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['everyone', 'Everyone'],
                      ['following', 'People you follow'],
                      ['no_one', 'No one'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => void patchSettings({ interactions: { allowMentionsFrom: val } })}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                        data.interactions.allowMentionsFrom === val
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                          : 'border-[var(--sw-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === 'comments' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Comments</h1>
              <div>
                <p className="text-sm font-medium">Allow comments from</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['everyone', 'Everyone'],
                      ['following', 'People you follow'],
                      ['followers', 'Your followers'],
                      ['mutuals', 'Mutuals'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => void patchSettings({ interactions: { allowCommentsFrom: val } })}
                      className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold ${
                        data.interactions.allowCommentsFrom === val
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                          : 'border-[var(--sw-border)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--sw-border)] pt-4">
                <div>
                  <p className="text-sm font-medium">Block comments from</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    {data.interactions.blockedCommentUserIds.length}{' '}
                    {data.interactions.blockedCommentUserIds.length === 1 ? 'person' : 'people'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerMode('blocked-comments')}
                  className="rounded-xl border border-[var(--sw-border)] px-3.5 py-1.5 text-xs font-semibold"
                >
                  Manage
                </button>
              </div>
            </div>
          )}

          {activeSection === 'sharing' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Sharing</h1>
              {(
                [
                  ['allowPostReshare', 'Allow post & reel resharing to stories', 'Let others share your posts to their story.'],
                  ['allowMessageShare', 'Allow sharing to messages', 'Let followers forward your posts and stories in DMs.'],
                  ['allowReelDownload', 'Allow others to download reels', 'Let viewers download your public reels.'],
                ] as const
              ).map(([key, label, desc]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">{label}</p>
                    <p className="text-xs text-[var(--sw-text-muted)]">{desc}</p>
                  </div>
                  <Toggle
                    checked={Boolean(data.interactions[key])}
                    onChange={(v) => void patchSettings({ interactions: { [key]: v } })}
                    label={label}
                  />
                </div>
              ))}
            </div>
          )}

          {activeSection === 'restricted' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-lg font-bold">Restricted accounts</h1>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    Comments from restricted accounts are hidden from others, and their DMs move to requests.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerMode('restricted')}
                  className="rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  Manage
                </button>
              </div>
              <div className="space-y-2">
                {data.privacy.restrictedUsers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--sw-text-muted)]">No restricted accounts.</p>
                ) : (
                  data.privacy.restrictedUsers.map((u) => (
                    <div key={u.id} className="flex items-center gap-3 rounded-xl bg-[var(--sw-bg)] p-2.5">
                      <img src={u.avatarUrl} alt={u.username} className="h-9 w-9 rounded-full object-cover" />
                      <div>
                        <p className="text-sm font-semibold">{u.username}</p>
                        <p className="text-xs text-[var(--sw-text-muted)]">{u.fullName}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeSection === 'hidden-words' && (
            <div className="space-y-5">
              <h1 className="text-lg font-bold">Hidden Words</h1>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Hide offensive comments</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">Automatically filter comments matching your hidden words.</p>
                </div>
                <Toggle
                  checked={data.interactions.hideOffensiveComments}
                  onChange={(v) => void patchSettings({ interactions: { hideOffensiveComments: v } })}
                  label="Hide offensive comments"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Hide offensive message requests</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">Filter incoming DMs containing hidden keywords.</p>
                </div>
                <Toggle
                  checked={data.interactions.hideOffensiveMessages}
                  onChange={(v) => void patchSettings({ interactions: { hideOffensiveMessages: v } })}
                  label="Hide offensive messages"
                />
              </div>
              <div className="border-t border-[var(--sw-border)] pt-4">
                <p className="text-sm font-medium">Custom words &amp; phrases</p>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={newHiddenWord}
                    onChange={(e) => setNewHiddenWord(e.target.value)}
                    placeholder="Add word or phrase..."
                    className="flex-1 rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2 text-xs outline-none focus:border-[var(--sw-accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const word = newHiddenWord.trim().toLowerCase();
                      if (!word) return;
                      const next = Array.from(new Set([...data.interactions.customHiddenWords, word]));
                      setNewHiddenWord('');
                      void patchSettings({ interactions: { customHiddenWords: next } });
                    }}
                    className="rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Add
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {data.interactions.customHiddenWords.map((w) => (
                    <span
                      key={w}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3 py-1 text-xs"
                    >
                      {w}
                      <button
                        type="button"
                        onClick={() =>
                          void patchSettings({
                            interactions: {
                              customHiddenWords: data.interactions.customHiddenWords.filter((x) => x !== w),
                            },
                          })
                        }
                        aria-label={`Remove ${w}`}
                        className="text-[var(--sw-text-muted)] hover:text-red-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <Dialog.Root open={confirmPublicOpen} onOpenChange={setConfirmPublicOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl">
            <div className="p-6">
              <Dialog.Title className="text-center text-lg font-bold">
                Switch to public?
              </Dialog.Title>
              <div className="mt-5 space-y-4 text-xs leading-relaxed text-[var(--sw-text-secondary)]">
                <div className="flex items-start gap-3.5">
                  <Film className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>
                    Anyone can see your posts, reels and stories, and can use your original audio and text.
                  </p>
                </div>
                <div className="flex items-start gap-3.5">
                  <AtSign className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>This won&apos;t change who can message, tag or @mention you.</p>
                </div>
                <div className="flex items-start gap-3.5">
                  <Repeat2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>
                    People can reuse all or part of your posts and reels in features like remixes, sequences, templates and stickers and download them as part of their reel or post.
                  </p>
                </div>
                <div className="flex items-start gap-3.5">
                  <SettingsIcon className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>You can turn off reuse for each post or reel or change the default in your settings.</p>
                </div>
                <div className="flex items-start gap-3.5">
                  <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>
                    All follow requests will be automatically approved unless you delete them now. Flagged requests won&apos;t be approved.
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--sw-border)] divide-y divide-[var(--sw-border)] text-center text-sm">
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await patchSettings(
                    { privacy: { isPrivate: false } },
                    'Account switched to public'
                  );
                  setConfirmPublicOpen(false);
                }}
                className="w-full py-3.5 font-semibold text-[var(--sw-sky)] hover:bg-[var(--sw-surface-hover)] disabled:opacity-50"
              >
                {saving ? 'Switching...' : 'Switch to public'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmPublicOpen(false)}
                className="w-full py-3.5 text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]"
              >
                Cancel
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={confirmPrivateOpen} onOpenChange={setConfirmPrivateOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl">
            <div className="p-6">
              <Dialog.Title className="text-center text-lg font-bold">
                Switch to private?
              </Dialog.Title>
              <div className="mt-5 space-y-4 text-xs leading-relaxed text-[var(--sw-text-secondary)]">
                <div className="flex items-start gap-3.5">
                  <Film className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>Only your followers will be able to see your photos and videos.</p>
                </div>
                <div className="flex items-start gap-3.5">
                  <AtSign className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>
                    This won&apos;t change who can message, tag or @mention you, but you won&apos;t be able to tag people who don&apos;t follow you.
                  </p>
                </div>
                <div className="flex items-start gap-3.5">
                  <Repeat2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--sw-text)]" />
                  <p>
                    No one can reuse your content. Swaya reels, posts and stories that previously used your content in features like remixes, sequences, templates or stickers will be deleted. If you switch back to a public profile within 24 hours, they will be restored.
                  </p>
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--sw-border)] divide-y divide-[var(--sw-border)] text-center text-sm">
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  await patchSettings(
                    { privacy: { isPrivate: true } },
                    'Account switched to private'
                  );
                  setConfirmPrivateOpen(false);
                }}
                className="w-full py-3.5 font-semibold text-[var(--sw-sky)] hover:bg-[var(--sw-surface-hover)] disabled:opacity-50"
              >
                {saving ? 'Switching...' : 'Switch to private'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmPrivateOpen(false)}
                className="w-full py-3.5 text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]"
              >
                Cancel
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <UserPickerModal
        open={pickerMode !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPickerMode(null);
        }}
        title={
          pickerMode === 'close-friends'
            ? 'Close Friends'
            : pickerMode === 'blocked'
              ? 'Block accounts'
              : pickerMode === 'restricted'
                ? 'Restricted accounts'
                : 'Block comments from'
        }
        subtitle="Search and select accounts."
        initialSelected={
          pickerMode === 'close-friends'
            ? data.privacy.closeFriendsUsers
            : pickerMode === 'blocked'
              ? data.privacy.blockedUsers
              : pickerMode === 'restricted'
                ? data.privacy.restrictedUsers
                : data.interactions.blockedCommentUsers
        }
        onSave={async (ids) => {
          if (pickerMode === 'close-friends') {
            await patchSettings({ privacy: { closeFriendsUserIds: ids } });
          } else if (pickerMode === 'blocked') {
            await patchSettings({ privacy: { blockedUserIds: ids } });
          } else if (pickerMode === 'restricted') {
            await patchSettings({ privacy: { restrictedUserIds: ids } });
          } else if (pickerMode === 'blocked-comments') {
            await patchSettings({ interactions: { blockedCommentUserIds: ids } });
          }
        }}
      />
    </div>
  );
};
export default SettingsPage;
