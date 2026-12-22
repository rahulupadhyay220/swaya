import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, X, UploadCloud } from 'lucide-react';
import { dismissToast, removeUpload } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

export const ToastHost: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const toasts = useSelector((s: RootState) => s.ui.toasts);
  const uploads = useSelector((s: RootState) => s.ui.uploads);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timers = toasts.map((t) =>
      window.setTimeout(() => dispatch(dismissToast(t.id)), 3500)
    );
    return () => timers.forEach(window.clearTimeout);
  }, [toasts, dispatch]);

  return (
    <div className="pointer-events-none fixed bottom-16 end-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 md:bottom-6">
      <AnimatePresence>
        {uploads.map((upload) => (
          <motion.div
            key={upload.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="pointer-events-auto rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-3 shadow-lg"
          >
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="flex items-center gap-2 truncate">
                <UploadCloud className="h-4 w-4 text-[var(--sw-accent)]" />
                <span className="truncate">{upload.fileName}</span>
              </span>
              <button
                type="button"
                onClick={() => dispatch(removeUpload(upload.id))}
                className="text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]"
                aria-label="Dismiss upload"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--sw-border-subtle)]">
              <div
                className="h-full bg-[var(--sw-accent)] transition-all duration-200"
                style={{ width: `${upload.progress}%` }}
              />
            </div>
          </motion.div>
        ))}

        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            className="pointer-events-auto flex items-center justify-between gap-2 rounded-xl border border-[var(--sw-border)] bg-[var(--sw-surface)] px-3.5 py-2.5 text-sm shadow-lg"
          >
            <div className="flex items-center gap-2">
              {toast.variant === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
              {toast.variant === 'error' && <AlertCircle className="h-4 w-4 text-[var(--sw-like)]" />}
              {toast.variant === 'info' && <Info className="h-4 w-4 text-[var(--sw-accent)]" />}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => dispatch(dismissToast(toast.id))}
              className="text-[var(--sw-text-secondary)] hover:text-[var(--sw-text)]"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
