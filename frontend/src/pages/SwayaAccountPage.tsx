import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  FileText,
  KeyRound,
  Laptop,
  Loader2,
  Mail,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { apolloClient } from '@/graphql/apolloClient';
import { apiFetch, clearStoredToken, setStoredToken } from '@/lib/apiClient';
import { addToast, logoutUser } from '@/store/uiSlice';
import { ForgotPasswordModal } from '@/components/auth/ForgotPasswordModal';
import { PasswordInput } from '@/components/ui/PasswordInput';
import type { AppDispatch } from '@/store';

interface ContactEntry {
  value: string;
  isPrimary: boolean;
  isVerified: boolean;
}

interface SessionEntry {
  sessionId: string;
  deviceName: string;
  platform: string;
  location: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

interface SwayaAccountData {
  id: string;
  username: string;
  fullName: string;
  email: string;
  avatarUrl: string;
  passwordUpdatedAt: string;
  emails: ContactEntry[];
  phones: ContactEntry[];
  twoFactor: {
    enabled: boolean;
    method: 'otp_email' | 'otp_sms' | 'auth_app';
    hasTotpSecret?: boolean;
    backupCodesCount: number;
    trustedDevices: Array<{ deviceId: string; name: string; addedAt: string }>;
  };
  sessions: SessionEntry[];
  securityCheckup: {
    recommendedCount: number;
    recommendedActions: string[];
  };
}

type SecurityPanel = 'overview' | 'contact-info' | 'change-password' | '2fa' | 'sessions';

export const SwayaAccountPage: React.FC = () => {
  const { subview } = useParams<{ subview?: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();

  const section = subview === 'info' ? 'info' : 'security';
  const [panel, setPanel] = useState<SecurityPanel>('overview');
  const [account, setAccount] = useState<SwayaAccountData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Contact info OTP flow
  const [addingContact, setAddingContact] = useState(false);
  const [contactType, setContactType] = useState<'email' | 'phone'>('email');
  const [contactValue, setContactValue] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);

  // Change password flow
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  // 2FA backup codes & TOTP QR setup
  const [generatedBackupCodes, setGeneratedBackupCodes] = useState<string[] | null>(null);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');

  // Sessions multi-select
  const [selectingSessions, setSelectingSessions] = useState(false);
  const [selectedSessionIds, setSelectedSessionIds] = useState<Set<string>>(new Set());

  const loadAccount = useCallback(async () => {
    try {
      const res = await apiFetch<{ account: SwayaAccountData }>('/api/account');
      setAccount(res.account);
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to load Swaya Account',
          variant: 'error',
        })
      );
    } finally {
      setLoading(false);
    }
  }, [dispatch]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    setPanel('overview');
  }, [section]);

  const handleSendContactOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactValue.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ devOtp?: string }>('/api/account/contact/send-otp', {
        method: 'POST',
        body: JSON.stringify({ type: contactType, value: contactValue.trim() }),
      });
      setOtpSent(true);
      setDevOtpHint(res.devOtp ?? null);
      dispatch(addToast({ message: `Verification OTP sent to ${contactValue.trim()}`, variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not send verification code',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyContactOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpCode.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ account: SwayaAccountData }>('/api/account/contact/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          type: contactType,
          value: contactValue.trim(),
          otp: otpCode.trim(),
        }),
      });
      setAccount(res.account);
      setAddingContact(false);
      setOtpSent(false);
      setContactValue('');
      setOtpCode('');
      setDevOtpHint(null);
      dispatch(addToast({ message: 'Contact info verified and added', variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Invalid verification code',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveContact = async (type: 'email' | 'phone', value: string) => {
    try {
      const res = await apiFetch<{ account: SwayaAccountData }>('/api/account/contact', {
        method: 'DELETE',
        body: JSON.stringify({ type, value }),
      });
      setAccount(res.account);
      dispatch(addToast({ message: 'Contact removed', variant: 'info' }));
    } catch {
      dispatch(addToast({ message: 'Could not remove primary contact', variant: 'error' }));
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword || newPassword.length < 6) {
      dispatch(addToast({ message: 'Enter current password and a 6+ char new password', variant: 'error' }));
      return;
    }
    if (newPassword !== confirmPassword) {
      dispatch(addToast({ message: 'New passwords do not match', variant: 'error' }));
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ token: string; account: SwayaAccountData }>('/api/account/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setStoredToken(res.token);
      setAccount(res.account);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      dispatch(addToast({ message: 'Password changed successfully', variant: 'success' }));
      setPanel('overview');
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to change password',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate2FA = async (payload: {
    enabled?: boolean;
    method?: 'otp_email' | 'otp_sms' | 'auth_app';
    regenerateBackupCodes?: boolean;
    removeTrustedDeviceId?: string;
  }) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ account: SwayaAccountData; backupCodes?: string[] }>(
        '/api/account/2fa',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      setAccount(res.account);
      if (res.backupCodes) setGeneratedBackupCodes(res.backupCodes);
      dispatch(addToast({ message: 'Two-factor authentication updated', variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Failed to update 2FA',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStartTotpSetup = async () => {
    setBusy(true);
    try {
      const res = await apiFetch<{ secret: string; qrDataUrl: string }>('/api/account/2fa/totp/setup', {
        method: 'POST',
      });
      setTotpSetup(res);
      setTotpCode('');
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not start authenticator setup',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTotpSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ account: SwayaAccountData }>('/api/account/2fa/totp/verify', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      setAccount(res.account);
      setTotpSetup(null);
      setTotpCode('');
      dispatch(addToast({ message: 'Authenticator app activated', variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Invalid authenticator code',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogoutDevices = async () => {
    const ids = Array.from(selectedSessionIds);
    if (ids.length === 0) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ account: SwayaAccountData; loggedOutCurrent: boolean }>(
        '/api/account/sessions/logout',
        {
          method: 'POST',
          body: JSON.stringify({ sessionIds: ids }),
        }
      );
      if (res.loggedOutCurrent) {
        clearStoredToken();
        await apolloClient.clearStore().catch(() => undefined);
        dispatch(logoutUser());
        navigate('/login', { replace: true });
        return;
      }
      setAccount(res.account);
      setSelectedSessionIds(new Set());
      setSelectingSessions(false);
      dispatch(addToast({ message: 'Selected devices logged out', variant: 'success' }));
    } catch (err) {
      dispatch(
        addToast({
          message: err instanceof Error ? err.message : 'Could not log out devices',
          variant: 'error',
        })
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadData = async () => {
    try {
      const exportData = await apiFetch<Record<string, unknown>>('/api/account/export');
      const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swaya-account-export-${account?.username ?? 'user'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      dispatch(addToast({ message: 'Swaya information exported', variant: 'success' }));
    } catch {
      dispatch(addToast({ message: 'Export failed', variant: 'error' }));
    }
  };

  const handleDeactivate = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/account/deactivate', { method: 'POST' });
      clearStoredToken();
      await apolloClient.clearStore().catch(() => undefined);
      dispatch(logoutUser());
      dispatch(addToast({ message: 'Account deactivated', variant: 'info' }));
      navigate('/login', { replace: true });
    } catch {
      dispatch(addToast({ message: 'Could not deactivate account', variant: 'error' }));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--sw-text-muted)]" />
      </div>
    );
  }

  if (!account) return null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[270px_1fr]">
        {/* Left Swaya Account Sidebar */}
        <aside className="space-y-4">
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Settings</span>
          </button>

          <div className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-4">
            <h1 className="text-lg font-bold">Swaya Account</h1>
            <p className="mt-1 text-xs leading-relaxed text-[var(--sw-text-muted)]">
              Control how your account works across Swaya.
            </p>

            <nav className="mt-4 space-y-1">
              <button
                type="button"
                onClick={() => navigate('/settings/account/security')}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition-colors ${section === 'security'
                  ? 'bg-[var(--sw-surface-hover)] font-semibold text-[var(--sw-text)]'
                  : 'text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]/60'
                  }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Login and security</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/settings/account/info')}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition-colors ${section === 'info'
                  ? 'bg-[var(--sw-surface-hover)] font-semibold text-[var(--sw-text)]'
                  : 'text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]/60'
                  }`}
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Your information and permissions</span>
              </button>
            </nav>
          </div>
        </aside>

        {/* Right Panel */}
        <section className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-6">
          {section === 'security' && panel === 'overview' && (
            <div className="space-y-6">
              <h2 className="text-xl font-bold">Login and security</h2>

              {/* Swaya Security Checkup */}
              <button
                type="button"
                onClick={() => setPanel(account.twoFactor.enabled ? 'sessions' : '2fa')}
                className="flex w-full items-center justify-between rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-4 py-3.5 text-start transition-colors hover:bg-[var(--sw-surface-hover)]"
              >
                <div className="flex items-center gap-3">
                  <ShieldAlert className="h-5 w-5 text-[var(--sw-sky)]" />
                  <div>
                    <p className="text-sm font-semibold">Swaya Security Checkup</p>
                    <p className="text-xs text-[var(--sw-sky)]">
                      {account.securityCheckup.recommendedCount === 0
                        ? 'All checks passed'
                        : `${account.securityCheckup.recommendedCount} recommended ${account.securityCheckup.recommendedCount === 1 ? 'action' : 'actions'
                        }`}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[var(--sw-text-muted)]" />
              </button>

              {/* Login & recovery */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Login &amp; recovery</h3>
                <p className="text-xs text-[var(--sw-text-muted)]">
                  Manage your passwords, login preferences and recovery methods.
                </p>
                <div className="overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] divide-y divide-[var(--sw-border)]">
                  <button
                    type="button"
                    onClick={() => setPanel('contact-info')}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-sm hover:bg-[var(--sw-surface-hover)]"
                  >
                    <span>Contact info</span>
                    <ChevronRight className="h-4 w-4 text-[var(--sw-text-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanel('change-password')}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-sm hover:bg-[var(--sw-surface-hover)]"
                  >
                    <span>Change password</span>
                    <ChevronRight className="h-4 w-4 text-[var(--sw-text-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPanel('2fa')}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-sm hover:bg-[var(--sw-surface-hover)]"
                  >
                    <span>Two-factor authentication</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--sw-text-muted)]">
                        {account.twoFactor.enabled ? 'On' : 'Off'}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--sw-text-muted)]" />
                    </div>
                  </button>
                </div>
              </div>

              {/* Security checks */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Security checks</h3>
                <p className="text-xs text-[var(--sw-text-muted)]">
                  Review security issues by running checks across devices and active sessions.
                </p>
                <div className="overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] divide-y divide-[var(--sw-border)]">
                  <button
                    type="button"
                    onClick={() => setPanel('sessions')}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-sm hover:bg-[var(--sw-surface-hover)]"
                  >
                    <span>Where you&apos;re logged in</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[var(--sw-text-muted)]">
                        {account.sessions.length} {account.sessions.length === 1 ? 'device' : 'devices'}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[var(--sw-text-muted)]" />
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Contact Info Sub-view */}
          {section === 'security' && panel === 'contact-info' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setPanel('overview');
                    setAddingContact(false);
                  }}
                  className="inline-flex items-center gap-2 text-sm font-semibold hover:opacity-80"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Contact info</span>
                </button>
                <button type="button" onClick={() => setPanel('overview')}>
                  <X className="h-4 w-4 text-[var(--sw-text-muted)]" />
                </button>
              </div>
              <p className="text-xs text-[var(--sw-text-muted)]">
                Use this info to log in or recover your Swaya account.
              </p>

              <div className="overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] divide-y divide-[var(--sw-border)]">
                {account.emails.map((e) => (
                  <div key={e.value} className="flex items-center justify-between px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <Mail className="h-4 w-4 text-[var(--sw-text-muted)]" />
                      <div>
                        <p className="text-sm font-medium">{e.value}</p>
                        <p className="text-[11px] text-emerald-400">
                          {e.isPrimary ? 'Primary email' : 'Verified'}
                        </p>
                      </div>
                    </div>
                    {!e.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveContact('email', e.value)}
                        className="text-xs text-rose-400 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                {account.phones.map((p) => (
                  <div key={p.value} className="flex items-center justify-between px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <Smartphone className="h-4 w-4 text-[var(--sw-text-muted)]" />
                      <div>
                        <p className="text-sm font-medium">{p.value}</p>
                        <p className="text-[11px] text-amber-400">Used for recovery &amp; 2FA</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveContact('phone', p.value)}
                      className="text-xs text-rose-400 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {!addingContact ? (
                <button
                  type="button"
                  onClick={() => setAddingContact(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--sw-border)] py-3 text-sm font-semibold text-[var(--sw-sky)] hover:bg-[var(--sw-surface-hover)]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add new contact info</span>
                </button>
              ) : (
                <div className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4 space-y-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setContactType('email');
                        setOtpSent(false);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contactType === 'email' ? 'bg-[var(--sw-accent)] text-white' : 'bg-[var(--sw-surface)]'
                        }`}
                    >
                      Add Email
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setContactType('phone');
                        setOtpSent(false);
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${contactType === 'phone' ? 'bg-[var(--sw-accent)] text-white' : 'bg-[var(--sw-surface)]'
                        }`}
                    >
                      Add Phone Number
                    </button>
                  </div>

                  {!otpSent ? (
                    <form onSubmit={handleSendContactOtp} className="space-y-2.5">
                      <input
                        type={contactType === 'email' ? 'email' : 'tel'}
                        value={contactValue}
                        onChange={(e) => setContactValue(e.target.value)}
                        placeholder={contactType === 'email' ? 'Enter email address' : '+91 98765 43210'}
                        className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingContact(false)}
                          className="rounded-xl border border-[var(--sw-border)] px-3.5 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded-xl bg-[var(--sw-accent)] px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Send OTP
                        </button>
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyContactOtp} className="space-y-2.5">
                      <p className="text-xs text-[var(--sw-text-secondary)]">
                        Enter the 6-digit verification OTP sent to <strong>{contactValue}</strong>.
                        {devOtpHint ? ` (Dev OTP: ${devOtpHint})` : ''}
                      </p>
                      <input
                        type="text"
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="6-digit OTP"
                        className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3.5 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setOtpSent(false)}
                          className="rounded-xl border border-[var(--sw-border)] px-3.5 py-1.5 text-xs"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="rounded-xl bg-[var(--sw-accent)] px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Verify &amp; Add
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Change Password Sub-view */}
          {section === 'security' && panel === 'change-password' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPanel('overview')}
                  className="inline-flex items-center gap-2 text-sm font-semibold hover:opacity-80"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Change password</span>
                </button>
                <button type="button" onClick={() => setPanel('overview')}>
                  <X className="h-4 w-4 text-[var(--sw-text-muted)]" />
                </button>
              </div>
              <p className="text-xs text-[var(--sw-text-muted)]">
                Your password must be at least 6 characters and should include a combination of numbers and letters.
              </p>

              <form onSubmit={handleChangePassword} className="space-y-3">
                <PasswordInput
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder={`Current password (Updated ${new Date(account.passwordUpdatedAt).toLocaleDateString()})`}
                  inputClassName="rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-3 ps-4 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
                <PasswordInput
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  inputClassName="rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-3 ps-4 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
                <PasswordInput
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-type new password"
                  inputClassName="rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-3 ps-4 text-sm outline-none focus:border-[var(--sw-accent)]"
                />

                <div>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-xs font-semibold text-[var(--sw-sky)] hover:underline"
                  >
                    Forgot your password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-full bg-[var(--sw-sky)] py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {busy ? 'Updating...' : 'Change password'}
                </button>
              </form>
            </div>
          )}

          {/* Two-Factor Authentication Sub-view */}
          {section === 'security' && panel === '2fa' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPanel('overview')}
                  className="inline-flex items-center gap-2 text-sm font-semibold hover:opacity-80"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Two-factor authentication is {account.twoFactor.enabled ? 'on' : 'off'}</span>
                </button>
                <button type="button" onClick={() => setPanel('overview')}>
                  <X className="h-4 w-4 text-[var(--sw-text-muted)]" />
                </button>
              </div>
              <p className="text-xs text-[var(--sw-text-muted)]">
                If you log in with your password on a device we don&apos;t recognize, Swaya will require a verification code.
              </p>

              <div className="flex items-center justify-between rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4">
                <div>
                  <p className="text-sm font-semibold">Two-factor authentication</p>
                  <p className="text-xs text-[var(--sw-text-muted)]">
                    {account.twoFactor.enabled ? 'Enabled on your Swaya account' : 'Recommended for account security'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleUpdate2FA({ enabled: !account.twoFactor.enabled })}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold ${account.twoFactor.enabled
                    ? 'border border-rose-500/40 text-rose-400 hover:bg-rose-500/10'
                    : 'bg-[var(--sw-accent)] text-white'
                    }`}
                >
                  {account.twoFactor.enabled ? 'Turn off' : 'Turn on'}
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--sw-text-muted)]">
                  How you get login codes
                </h3>
                <div className="overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] divide-y divide-[var(--sw-border)]">
                  <button
                    type="button"
                    onClick={() => void handleUpdate2FA({ enabled: true, method: 'otp_sms' })}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-start hover:bg-[var(--sw-surface-hover)]"
                  >
                    <div>
                      <p className="text-sm font-medium">SMS or Email OTP</p>
                      <p className="text-xs text-[var(--sw-text-muted)]">
                        Send a 6-digit code to {account.phones[0]?.value || account.email}
                      </p>
                    </div>
                    {account.twoFactor.method !== 'auth_app' && (
                      <Check className="h-4 w-4 text-emerald-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleUpdate2FA({ regenerateBackupCodes: true })}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-start hover:bg-[var(--sw-surface-hover)]"
                  >
                    <div>
                      <p className="text-sm font-medium">Backup codes</p>
                      <p className="text-xs text-[var(--sw-text-muted)]">
                        {account.twoFactor.backupCodesCount} codes available • Click to generate fresh codes
                      </p>
                    </div>
                    <KeyRound className="h-4 w-4 text-[var(--sw-text-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartTotpSetup()}
                    className="flex w-full items-center justify-between px-4 py-3.5 text-start hover:bg-[var(--sw-surface-hover)]"
                  >
                    <div>
                      <p className="text-sm font-medium">Authentication app</p>
                      <p className="text-xs text-emerald-400">
                        Recommended • {account.twoFactor.hasTotpSecret ? 'Configured (Click to reconfigure)' : 'Scan QR in Google Authenticator or Duo'}
                      </p>
                    </div>
                    {account.twoFactor.method === 'auth_app' && account.twoFactor.hasTotpSecret && (
                      <Check className="h-4 w-4 text-emerald-400" />
                    )}
                  </button>
                </div>
              </div>

              {totpSetup && (
                <form
                  onSubmit={handleVerifyTotpSetup}
                  className="rounded-2xl border border-[var(--sw-accent)]/40 bg-[var(--sw-bg)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold">Scan QR code in Google Authenticator or Duo</p>
                    <button
                      type="button"
                      onClick={() => setTotpSetup(null)}
                      className="text-xs text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="flex flex-col items-center gap-3 sm:flex-row">
                    <img
                      src={totpSetup.qrDataUrl}
                      alt="Authenticator QR Code"
                      className="h-36 w-36 rounded-xl bg-white p-2"
                    />
                    <div className="min-w-0 flex-1 space-y-2 text-xs">
                      <p className="text-[var(--sw-text-secondary)]">
                        Can&apos;t scan? Enter this setup key manually:
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="truncate rounded bg-[var(--sw-surface)] px-2.5 py-1.5 font-mono text-[11px]">
                          {totpSetup.secret}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(totpSetup.secret);
                            dispatch(addToast({ message: 'Setup key copied', variant: 'info' }));
                          }}
                          className="shrink-0 rounded-lg border border-[var(--sw-border)] px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Copy
                        </button>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          maxLength={6}
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value)}
                          placeholder="6-digit app code"
                          className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3 py-2 text-xs outline-none focus:border-[var(--sw-accent)]"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="shrink-0 rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                        >
                          Verify
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}

              {generatedBackupCodes && (
                <div className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4">
                  <p className="text-xs font-semibold">Save your backup codes</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                    {generatedBackupCodes.map((c) => (
                      <span key={c} className="rounded bg-[var(--sw-surface)] px-2.5 py-1 text-center">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--sw-text-muted)]">
                  Authorized logins — Trusted devices
                </h3>
                <div className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-3 space-y-2">
                  {account.twoFactor.trustedDevices.length === 0 ? (
                    <p className="py-2 text-center text-xs text-[var(--sw-text-muted)]">
                      No trusted devices saved yet.
                    </p>
                  ) : (
                    account.twoFactor.trustedDevices.map((d) => (
                      <div key={d.deviceId} className="flex items-center justify-between text-xs">
                        <span>{d.name}</span>
                        <button
                          type="button"
                          onClick={() => void handleUpdate2FA({ removeTrustedDeviceId: d.deviceId })}
                          className="text-rose-400 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Where You're Logged In Sub-view */}
          {section === 'security' && panel === 'sessions' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setPanel('overview');
                    setSelectingSessions(false);
                  }}
                  className="inline-flex items-center gap-2 text-sm font-semibold hover:opacity-80"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Profile login activity</span>
                </button>
                <button type="button" onClick={() => setPanel('overview')}>
                  <X className="h-4 w-4 text-[var(--sw-text-muted)]" />
                </button>
              </div>
              <p className="text-xs text-[var(--sw-text-muted)]">
                Your profile is currently logged in on these devices:
              </p>

              <div className="space-y-4">
                {account.sessions.filter((s) => s.isCurrent).map((s) => (
                  <div
                    key={s.sessionId}
                    className="flex items-center justify-between rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-4 py-3.5"
                  >
                    <div className="flex items-center gap-3">
                      <Laptop className="h-5 w-5 text-[var(--sw-text-secondary)]" />
                      <div>
                        <p className="text-sm font-semibold">{s.deviceName}</p>
                        <p className="text-xs text-[var(--sw-text-muted)]">
                          {s.location} • <span className="font-semibold text-emerald-400">This device</span>
                        </p>
                      </div>
                    </div>
                  </div>
                ))}

                <div>
                  <h3 className="mb-2 text-xs font-semibold text-[var(--sw-text-secondary)]">
                    Logins on other devices
                  </h3>
                  <div className="overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] divide-y divide-[var(--sw-border)]">
                    {account.sessions.filter((s) => !s.isCurrent).length === 0 ? (
                      <p className="px-4 py-4 text-xs text-[var(--sw-text-muted)]">
                        No other active device sessions.
                      </p>
                    ) : (
                      account.sessions
                        .filter((s) => !s.isCurrent)
                        .map((s) => {
                          const checked = selectedSessionIds.has(s.sessionId);
                          return (
                            <div
                              key={s.sessionId}
                              onClick={() => {
                                if (!selectingSessions) setSelectingSessions(true);
                                setSelectedSessionIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(s.sessionId)) next.delete(s.sessionId);
                                  else next.add(s.sessionId);
                                  return next;
                                });
                              }}
                              className="flex cursor-pointer items-center justify-between px-4 py-3.5 hover:bg-[var(--sw-surface-hover)]"
                            >
                              <div className="flex items-center gap-3">
                                <Smartphone className="h-5 w-5 text-[var(--sw-text-secondary)]" />
                                <div>
                                  <p className="text-sm font-medium">{s.deviceName}</p>
                                  <p className="text-xs text-[var(--sw-text-muted)]">
                                    {s.location} • {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleString() : 'Active'}
                                  </p>
                                </div>
                              </div>
                              {selectingSessions && (
                                <span
                                  className={`flex h-5 w-5 items-center justify-center rounded border ${checked ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)] text-white' : 'border-zinc-500'
                                    }`}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                </span>
                              )}
                            </div>
                          );
                        })
                    )}

                    {account.sessions.some((s) => !s.isCurrent) && (
                      <div className="px-4 py-3">
                        {!selectingSessions ? (
                          <button
                            type="button"
                            onClick={() => setSelectingSessions(true)}
                            className="text-xs font-semibold text-rose-500 hover:underline"
                          >
                            Select devices to log out
                          </button>
                        ) : (
                          <div className="flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectingSessions(false);
                                setSelectedSessionIds(new Set());
                              }}
                              className="text-xs text-[var(--sw-text-muted)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={busy || selectedSessionIds.size === 0}
                              onClick={() => void handleLogoutDevices()}
                              className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Log out selected ({selectedSessionIds.size})
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Your Information and Permissions */}
          {section === 'info' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold">Your information and permissions</h2>
                <p className="mt-1 text-xs text-[var(--sw-text-muted)]">
                  Manage your Swaya data, download your account archive, or deactivate your profile.
                </p>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-4">
                <div>
                  <p className="text-sm font-semibold">Download your Swaya information</p>
                  <p className="mt-1 text-xs text-[var(--sw-text-muted)]">
                    Export a JSON copy of your profile, posts, stories, and settings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadData()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--sw-accent)] px-4 py-2 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
                <div>
                  <p className="text-sm font-semibold text-rose-400">Deactivate Swaya account</p>
                  <p className="mt-1 text-xs text-[var(--sw-text-muted)]">
                    Sign out all active devices and temporarily deactivate your profile.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeactivate()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Deactivate</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <ForgotPasswordModal open={forgotOpen} onOpenChange={setForgotOpen} />
    </div>
  );
};
export default SwayaAccountPage;
