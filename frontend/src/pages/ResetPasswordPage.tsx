import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch } from '@/store';

export const ResetPasswordPage: React.FC = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const token = params.get('token') ?? '';

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError('Missing verification token.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not reset password');
      setDone(true);
      dispatch(addToast({ message: 'Password reset! Sign in with your new password.', variant: 'success' }));
      window.setTimeout(() => navigate('/login', { replace: true }), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--sw-bg)] px-4 py-10 text-[var(--sw-text)]">
      <div className="w-full max-w-[400px] rounded-3xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <img
            src="/wordmark.jpg"
            alt="SWAYA"
            className="h-11 w-36 rounded-xl bg-white object-contain px-3 py-1"
          />
          <h1 className="mt-5 text-xl font-bold">Set a new password</h1>
          <p className="mt-1 text-xs text-[var(--sw-text-secondary)]">
            Create a strong password with at least 6 characters.
          </p>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {done ? (
          <div className="mt-6 flex flex-col items-center gap-2 text-center text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
            <p className="text-sm font-semibold">Password updated! Redirecting to login...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
                New password
              </label>
              <div className="relative">
                <input
                  type={show ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2.5 ps-3.5 pe-10 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute inset-y-0 end-0 flex items-center pe-3 text-[var(--sw-text-muted)]"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--sw-text-secondary)]">
                Confirm password
              </label>
              <div className="relative">
                <input
                  type={show ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2.5 ps-3.5 pe-10 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 end-0 flex items-center pe-3 text-[var(--sw-text-muted)]"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sw-accent)] py-2.5 text-sm font-semibold text-white"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Reset password</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
export default ResetPasswordPage;
