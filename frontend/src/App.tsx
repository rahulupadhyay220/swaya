import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from 'react-error-boundary';
import type { RootState } from '@/store';
import { useRealtime } from '@/hooks/useRealtime';
import { SidebarNav } from '@/components/layout/SidebarNav';
import { BottomNav, MobileTopBar } from '@/components/layout/BottomNav';
import { ModalPortalHost } from '@/components/layout/ModalPortalHost';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { ToastHost } from '@/components/ui/ToastHost';
import { PostCardSkeleton } from '@/components/ui/Skeletons';

const HomeFeedPage = lazy(() => import('@/pages/HomeFeedPage'));
const SearchPage = lazy(() => import('@/pages/SearchPage'));
const ReelsPage = lazy(() => import('@/pages/ReelsPage'));
const MessagesPage = lazy(() => import('@/pages/MessagesPage'));
const ProfilePage = lazy(() => import('@/pages/ProfilePage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));

const RouteFallback = () => (
  <div className="mx-auto max-w-[560px] space-y-6 p-4">
    <PostCardSkeleton />
  </div>
);

export const App: React.FC = () => {
  const { i18n } = useTranslation();
  const theme = useSelector((s: RootState) => s.ui.theme);
  const language = useSelector((s: RootState) => s.ui.language);
  const collapsed = useSelector((s: RootState) => s.ui.sidebarCollapsed);

  useRealtime(true);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = language;
    html.dir = language === 'ar' ? 'rtl' : 'ltr';
    if (i18n.language !== language) {
      void i18n.changeLanguage(language);
    }
  }, [language, i18n]);

  return (
    <BrowserRouter>
      <div className="min-h-dvh bg-[var(--sw-bg)] text-[var(--sw-text)]">
        <SidebarNav />
        <MobileTopBar />

        <main
          className={`pb-24 md:pb-8 transition-[padding] duration-200 ${
            collapsed ? 'md:ps-[72px]' : 'md:ps-[72px] xl:ps-[228px]'
          }`}
        >
          <ErrorBoundary
            fallback={
              <div className="flex min-h-[60vh] flex-col items-center justify-center p-6 text-center">
                <p className="text-base font-semibold">Something went wrong rendering this view.</p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="mt-3 rounded-lg bg-[var(--sw-accent)] px-4 py-2 text-sm font-semibold text-white"
                >
                  Reload SWAYA
                </button>
              </div>
            }
          >
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                <Route path="/" element={<HomeFeedPage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/reels" element={<ReelsPage />} />
                <Route
                  path="/messages"
                  element={
                    <ProtectedRoute>
                      <MessagesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>

        <BottomNav />
        <ModalPortalHost />
        <ToastHost />
      </div>
    </BrowserRouter>
  );
};

export default App;
