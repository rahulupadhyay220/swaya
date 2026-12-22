import React, { useState } from 'react';
import { flushSync } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import { AnimatePresence, motion } from 'framer-motion';
import { MoonStars, Sun } from '@phosphor-icons/react';
import { setTheme } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

interface SymbioteThemeToggleProps {
  compact?: boolean;
}

export const SymbioteThemeToggle: React.FC<SymbioteThemeToggleProps> = React.memo(
  ({ compact = false }) => {
    const dispatch = useDispatch<AppDispatch>();
    const theme = useSelector((s: RootState) => s.ui.theme);
    const isDark = theme === 'dark';
    const [pulseKey, setPulseKey] = useState(0);

    const handleToggle = (e: React.MouseEvent<HTMLButtonElement>) => {
      const nextTheme = isDark ? 'light' : 'dark';
      setPulseKey((k) => k + 1);

      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const docWithTransition = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };

      if (
        typeof docWithTransition.startViewTransition === 'function' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        const transition = docWithTransition.startViewTransition(() => {
          flushSync(() => {
            document.documentElement.classList.toggle('dark', nextTheme === 'dark');
            dispatch(setTheme(nextTheme));
          });
        });

        void transition.ready.then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 580,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        });
      } else {
        dispatch(setTheme(nextTheme));
      }
    };

    return (
      <motion.button
        type="button"
        onClick={handleToggle}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.86 }}
        transition={{ type: 'spring', stiffness: 450, damping: 20 }}
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'Switch to light theme' : 'Switch to symbiote dark theme'}
        title={isDark ? 'Symbiote Dark Mode' : 'Light Mode'}
        className={`relative flex items-center justify-center rounded-full border transition-colors duration-300 ${
          compact ? 'h-8 w-8' : 'h-9 w-9'
        } ${
          isDark
            ? 'border-[var(--sw-accent)]/60 bg-[var(--sw-surface)] text-white shadow-[0_0_14px_rgba(99,102,241,0.35)]'
            : 'border-[var(--sw-border)] bg-[var(--sw-surface)] text-[var(--sw-accent)] shadow-xs'
        }`}
      >
        {/* Shockwave ring on click */}
        <AnimatePresence>
          {pulseKey > 0 && (
            <motion.span
              key={pulseKey}
              initial={{ scale: 0.8, opacity: 0.75 }}
              animate={{ scale: 2.1, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[var(--sw-accent)]"
            />
          )}
        </AnimatePresence>

        {/* Orbital Eclipse Icon Rotation */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={isDark ? 'moon' : 'sun'}
            initial={{ rotate: -90, scale: 0.4, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={{ rotate: 90, scale: 0.4, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 22 }}
            className="flex items-center justify-center"
          >
            {isDark ? (
              <MoonStars size={compact ? 16 : 18} weight="fill" className="text-[var(--sw-accent-hover)]" />
            ) : (
              <Sun size={compact ? 16 : 18} weight="fill" className="text-[var(--sw-accent)]" />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    );
  }
);
SymbioteThemeToggle.displayName = 'SymbioteThemeToggle';
