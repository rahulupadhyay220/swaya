import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Globe, LogOut, ShieldCheck, UserCheck } from 'lucide-react';
import { apolloClient } from '@/graphql/apolloClient';
import { clearStoredToken, logoutRequest } from '@/lib/apiClient';
import { setLanguage, addToast, logoutUser } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

export const SettingsPage: React.FC = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const language = useSelector((s: RootState) => s.ui.language);
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);

  const handleLogout = async () => {
    await logoutRequest();
    clearStoredToken();
    await apolloClient.clearStore().catch(() => undefined);
    dispatch(logoutUser());
    dispatch(addToast({ message: 'Signed out', variant: 'info' }));
    navigate('/login', { replace: true });
  };

  const handleLangChange = (lang: 'en' | 'ar') => {
    dispatch(setLanguage(lang));
    dispatch(addToast({ message: lang === 'ar' ? 'RTL Arabic enabled' : 'LTR English enabled', variant: 'success' }));
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold font-display">{t('settings.title')}</h1>

      <div className="mt-6 space-y-4">
        <section className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sw-text-secondary)]">
            <Globe className="h-4 w-4" />
            <h2>{t('settings.language')}</h2>
          </div>
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              onClick={() => handleLangChange('en')}
              className={`rounded-xl border px-4 py-2 text-sm font-medium ${language === 'en'
                ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                : 'border-[var(--sw-border)]'
                }`}
            >
              {t('settings.english')}
            </button>
            <button
              type="button"
              onClick={() => handleLangChange('ar')}
              className={`rounded-xl border px-4 py-2 text-sm font-medium ${language === 'ar'
                ? 'border-[var(--sw-accent)] bg-[var(--sw-accent)]/15 text-[var(--sw-accent)]'
                : 'border-[var(--sw-border)]'
                }`}
            >
              {t('settings.arabic')}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sw-text-secondary)]">
            <ShieldCheck className="h-4 w-4" />
            <h2>{t('settings.telemetry')}</h2>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--sw-text-secondary)]">
            Web Vitals (LCP, INP, CLS) are batched via requestIdleCallback. Offline feed metadata is cached in IndexedDB via idb-keyval, backed by Workbox Service Worker.
          </p>
        </section>

        <section className="rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sw-text-secondary)]">
                <UserCheck className="h-4 w-4" />
                <h2>Account Session</h2>
              </div>
              <p className="mt-1 text-xs text-[var(--sw-text-muted)]">
                {currentUser ? `Signed in as @${currentUser.username} (${currentUser.email ?? ''})` : 'Active authenticated session'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 transition-colors hover:bg-red-500/20"
            >
              <LogOut className="h-4 w-4" />
              <span>Log Out</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
export default SettingsPage;
