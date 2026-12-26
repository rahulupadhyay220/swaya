import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Loader2, Mail, Search, X } from 'lucide-react';

interface FoundAccount {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string;
  maskedEmail: string;
}

interface ForgotPasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  open,
  onOpenChange,
}) => {
  const navigate = useNavigate();
  const [step, setStep] = useState<'lookup' | 'select' | 'sent'>('lookup');
  const [query, setQuery] = useState('');
  const [accounts, setAccounts] = useState<FoundAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetState = () => {
    setStep('lookup');
    setQuery('');
    setAccounts([]);
    setSelectedId(null);
    setMaskedEmail('');
    setDevResetToken(null);
    setError(null);
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setError('Enter your registered email address or phone number.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot-password/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'No account found');
      const list = (data.accounts ?? []) as FoundAccount[];
      setAccounts(list);
      setSelectedId(list[0]?.id ?? null);
      setStep('select');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account lookup failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSendLink = async () => {
    if (!selectedId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/forgot-password/send-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: selectedId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not send verification link');
      setMaskedEmail(data.maskedEmail ?? '');
      setDevResetToken(data.devResetToken ?? null);
      setStep('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) resetState();
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-6 text-[var(--sw-text)] shadow-2xl">
          <div className="flex items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              {step === 'select' && (
                <button
                  type="button"
                  onClick={() => setStep('lookup')}
                  className="rounded-full p-1 hover:bg-[var(--sw-surface-hover)]"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <Dialog.Title className="text-base font-bold">Find your Swaya account</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="rounded-full p-1.5 text-[var(--sw-text-muted)] hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {error && (
            <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
              {error}
            </div>
          )}

          {step === 'lookup' && (
            <form onSubmit={handleLookup} className="space-y-4">
              <p className="text-xs leading-relaxed text-[var(--sw-text-secondary)]">
                Enter your registered email address or mobile number to find your Swaya account.
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sw-text-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Email or mobile number"
                  className="w-full rounded-xl border border-[var(--sw-border)] bg-[var(--sw-bg)] py-2.5 ps-9 pe-3 text-sm outline-none focus:border-[var(--sw-accent)]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sw-accent)] py-2.5 text-sm font-semibold text-white"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Search</span>
              </button>
            </form>
          )}

          {step === 'select' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--sw-text-secondary)]">
                Select the account you want to recover and click Continue.
              </p>
              <div className="space-y-2">
                {accounts.map((acc) => {
                  const selected = selectedId === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setSelectedId(acc.id)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-start transition-colors ${
                        selected
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/10'
                          : 'border-[var(--sw-border)] bg-[var(--sw-bg)]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={acc.avatarUrl}
                          alt={acc.username}
                          className="h-10 w-10 rounded-full object-cover"
                        />
                        <div>
                          <p className="text-sm font-semibold">{acc.fullName}</p>
                          <p className="text-xs text-[var(--sw-text-muted)]">
                            @{acc.username} • {acc.maskedEmail}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`h-4 w-4 rounded-full border-2 ${
                          selected ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]' : 'border-zinc-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={loading || !selectedId}
                onClick={() => void handleSendLink()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sw-accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Continue</span>
              </button>
            </div>
          )}

          {step === 'sent' && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <Mail className="h-6 w-6" />
              </div>
              <div>
                <p className="text-sm font-semibold">Verification link sent</p>
                <p className="mt-1 text-xs text-[var(--sw-text-secondary)]">
                  We sent a password reset verification link to <strong>{maskedEmail}</strong>.
                </p>
              </div>
              {devResetToken && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenChange(false);
                    navigate(`/reset-password?token=${devResetToken}`);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sw-accent)] py-2.5 text-xs font-semibold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Open verification link now (Dev)
                </button>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
