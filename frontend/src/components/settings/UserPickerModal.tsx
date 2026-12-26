import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BadgeCheck, Check, Loader2, Search, X } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';

export interface PickerUser {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string;
  isVerified: boolean;
}

interface UserPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle: string;
  initialSelected: PickerUser[];
  onSave: (selectedIds: string[]) => Promise<void>;
}

export const UserPickerModal: React.FC<UserPickerModalProps> = ({
  open,
  onOpenChange,
  title,
  subtitle,
  initialSelected,
  onSave,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PickerUser[]>([]);
  const [selectedMap, setSelectedMap] = useState<Map<string, PickerUser>>(new Map());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const map = new Map<string, PickerUser>();
    for (const u of initialSelected) {
      map.set(u.id, u);
    }
    setSelectedMap(map);
    setQuery('');
  }, [open, initialSelected]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      const endpoint = query.trim()
        ? `/api/search?q=${encodeURIComponent(query.trim())}`
        : '/api/users/suggested';
      void apiFetch<{ users?: PickerUser[] }>(endpoint)
        .then((res) => {
          if (!cancelled) setResults(res.users ?? []);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  const toggleUser = (user: PickerUser) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(user.id)) next.delete(user.id);
      else next.set(user.id, user);
      return next;
    });
  };

  // Merge selected users at the top when search is empty so they're easy to deselect
  const displayList: PickerUser[] = (() => {
    if (query.trim()) return results;
    const map = new Map<string, PickerUser>();
    for (const u of selectedMap.values()) map.set(u.id, u);
    for (const u of results) {
      if (!map.has(u.id)) map.set(u.id, u);
    }
    return Array.from(map.values());
  })();

  const handleDone = async () => {
    setSaving(true);
    try {
      await onSave(Array.from(selectedMap.keys()));
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[85dvh] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-text)] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[var(--sw-border)] px-4 py-3.5">
            <div>
              <Dialog.Title className="text-sm font-bold">{title}</Dialog.Title>
              <p className="text-[11px] text-[var(--sw-text-muted)]">{subtitle}</p>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--sw-surface-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          <div className="border-b border-[var(--sw-border)] px-4 py-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sw-text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search people..."
                className="w-full rounded-xl bg-[var(--sw-bg)] py-2 ps-9 pe-3 text-xs outline-none focus:ring-1 focus:ring-[var(--sw-accent)]"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1">
            {loading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--sw-text-muted)]" />
              </div>
            ) : displayList.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--sw-text-muted)]">No users found.</p>
            ) : (
              displayList.map((u) => {
                const selected = selectedMap.has(u.id);
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleUser(u)}
                    className="flex w-full items-center justify-between rounded-xl px-2 py-2 text-start transition-colors hover:bg-[var(--sw-surface-hover)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={u.avatarUrl}
                        alt={u.username}
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="truncate text-sm font-semibold">{u.username}</span>
                          {u.isVerified && (
                            <BadgeCheck className="h-3.5 w-3.5 shrink-0 fill-[var(--sw-verified)] text-white" />
                          )}
                        </div>
                        <p className="truncate text-xs text-[var(--sw-text-muted)]">{u.fullName}</p>
                      </div>
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selected
                          ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)] text-white'
                          : 'border-[var(--sw-text-muted)]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between border-t border-[var(--sw-border)] px-4 py-3">
            <span className="text-xs text-[var(--sw-text-muted)]">
              {selectedMap.size} {selectedMap.size === 1 ? 'person' : 'people'} selected
            </span>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDone()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--sw-accent)] px-5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3 w-3 animate-spin" />}
              Done
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
