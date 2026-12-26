import React, { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { apolloClient } from '@/graphql/apolloClient';
import { loginRequest, registerRequest, setStoredToken } from '@/lib/apiClient';
import { addToast, setAuthenticated, setCurrentUser } from '@/store/uiSlice';
import { ForgotPasswordModal } from '@/components/auth/ForgotPasswordModal';
import type { AppDispatch } from '@/store';

type AuthMode = 'login' | 'register';

const USERNAME_REGEX = /^(?!.*\.\.)(?!\.)[a-z0-9._]{3,30}(?<!\.)$/;

export const AuthPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [usernameHint, setUsernameHint] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [twoFactorStep, setTwoFactorStep] = useState<{
    maskedContact: string;
    method: string;
    devOtp?: string;
  } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [rememberDevice, setRememberDevice] = useState(true);
  const [forgotOpen, setForgotOpen] = useState(false);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setUsernameHint(null);
  };

  const handleUsernameChange = (raw: string) => {
    const lower = raw.toLowerCase();
    if (/[^a-z0-9._]/.test(lower)) {
      setUsernameHint('Only letters, numbers, periods (.) and underscores (_) are allowed — no @ or spaces.');
    } else {
      setUsernameHint(null);
    }
    setUsername(lower.replace(/[^a-z0-9._]/g, '').slice(0, 30));
  };

  const validate = (): string | null => {
    if (mode === 'login') {
      if (!identifier.trim()) {
        return 'Please enter your username or email.';
      }
      if (!password) {
        return 'Please enter your password.';
      }
      return null;
    }

    if (!fullName.trim()) {
      return 'Please enter your full name.';
    }
    const cleanUsername = username.trim().toLowerCase();
    if (!USERNAME_REGEX.test(cleanUsername)) {
      return 'Username must be 3–30 characters using only letters, numbers, periods, and underscores (cannot start/end with a period or contain ..).';
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return 'Please enter a valid email address.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      if (mode === 'login') {
        const res = await loginRequest(identifier.trim(), password, {
          twoFactorCode: twoFactorStep ? twoFactorCode.trim() : undefined,
          rememberDevice: twoFactorStep ? rememberDevice : undefined,
        });
        if ('requires2FA' in res && res.requires2FA) {
          setTwoFactorStep({
            maskedContact: res.maskedContact,
            method: res.method,
            devOtp: res.devOtp,
          });
          setLoading(false);
          return;
        }
        if ('token' in res) {
          setStoredToken(res.token);
          dispatch(setCurrentUser(res.user));
          dispatch(setAuthenticated(true));
          await apolloClient.resetStore().catch(() => undefined);
          dispatch(addToast({ message: `Welcome back, @${res.user.username}`, variant: 'success' }));
          navigate('/', { replace: true });
        }
        return;
      }

      const data = await registerRequest({
        username: username.trim().toLowerCase(),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });

      setStoredToken(data.token);
      dispatch(setCurrentUser(data.user));
      dispatch(setAuthenticated(true));
      await apolloClient.resetStore().catch(() => undefined);
      dispatch(addToast({ message: `Welcome to SWAYA, @${data.user.username}`, variant: 'success' }));
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--sw-bg)] px-4 py-10 text-[var(--sw-text)]">
      <div className="w-full max-w-[420px] rounded-3xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-7 shadow-2xl">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <img
            src="/wordmark.jpg"
            alt="SWAYA"
            className="h-12 w-40 rounded-xl bg-white object-contain px-3 py-1.5"
          />
          <h1 className="mt-5 text-xl font-bold tracking-tight">
            {mode === 'login' ? 'Sign in to SWAYA' : 'Create your account'}
          </h1>
          <p className="mt-1 text-xs text-[var(--sw-text-secondary)]">
            {mode === 'login'
              ? 'Enter your username or email and password to continue'
              : 'Join SWAYA to share photos, reels, and stories'}
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="mt-6 grid grid-cols-2 rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-[var(--sw-accent)] text-white'
                : 'text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-[var(--sw-accent)] text-white'
                : 'text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]'
            }`}
          >
            Create Account
          </button>
        </div>

        {/* Inline Error */}
        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
          {mode === 'login' ? (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
                Username or Email
              </label>
              <input
                type="text"
                name="identifier"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="username or you@example.com"
                autoComplete="username"
                className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[var(--sw-accent)]"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
                  Full Name
                </label>
                <input
                  type="text"
                  name="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Rahul Upadhyay"
                  autoComplete="name"
                  className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[var(--sw-accent)]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
                  Username
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3.5 text-sm text-[var(--sw-text-muted)]">
                    @
                  </span>
                  <input
                    type="text"
                    name="username"
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    placeholder="rahul.upadhyay"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2.5 ps-8 pe-3.5 text-sm outline-none transition-colors focus:border-[var(--sw-accent)]"
                  />
                </div>
                <p className={`mt-1 text-[11px] ${usernameHint ? 'text-amber-400' : 'text-[var(--sw-text-muted)]'}`}>
                  {usernameHint ?? 'Letters, numbers, periods (.) and underscores (_) only.'}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-[var(--sw-accent)]"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2.5 ps-3.5 pe-10 text-sm outline-none transition-colors focus:border-[var(--sw-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 end-0 flex items-center pe-3 text-[var(--sw-text-muted)] hover:text-[var(--sw-text)]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {twoFactorStep && mode === 'login' && (
            <div className="rounded-xl border border-[var(--sw-accent)]/40 bg-[var(--sw-accent)]/10 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="h-4 w-4 text-[var(--sw-accent)]" />
                <span>Two-factor authentication</span>
              </div>
              <p className="text-[11px] text-[var(--sw-text-secondary)]">
                {twoFactorStep.method === 'auth_app'
                  ? 'Enter the 6-digit code from Google Authenticator / Duo (or a backup code).'
                  : `Enter the 6-digit login code sent to ${twoFactorStep.maskedContact} (or a backup code).`}
                {twoFactorStep.devOtp ? ` Dev code: ${twoFactorStep.devOtp}` : ''}
              </p>
              <input
                type="text"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value)}
                placeholder="6-digit code or backup code"
                className="w-full rounded-lg border border-[var(--sw-border)] bg-[var(--sw-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--sw-accent)]"
              />
              <label className="flex items-center gap-2 text-[11px] text-[var(--sw-text-secondary)]">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                />
                <span>Trust this device</span>
              </label>
            </div>
          )}

          {mode === 'login' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-xs font-medium text-[var(--sw-accent)] hover:underline"
              >
                Forgot your password?
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sw-accent)] px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
              </>
            ) : (
              <>
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      </div>
      <ForgotPasswordModal open={forgotOpen} onOpenChange={setForgotOpen} />
    </div>
  );
};

export default AuthPage;
