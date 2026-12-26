import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from 'react-error-boundary';
import type { AppDispatch, RootState } from '@/store';
import { logoutUser, setCurrentUser, setUnreadNotifications } from '@/store/uiSlice';
import { AuthExpiredError, apiFetch, clearStoredToken, fetchMeRequest, getStoredToken } from '@/lib/apiClient';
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
const SavedPage = lazy(() => import('@/pages/SavedPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const SwayaAccountPage = lazy(() => import('@/pages/SwayaAccountPage'));
const StorySettingsPage = lazy(() => import('@/pages/StorySettingsPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const AuthPage = lazy(() => import('@/pages/AuthPage'));

const RouteFallback = () => (
  <div className="mx-auto max-w-[560px] space-y-6 p-4">
    <PostCardSkeleton />
  </div>
);

export const App: React.FC = () => {
  const { i18n } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const theme = useSelector((s: RootState) => s.ui.theme);
  const language = useSelector((s: RootState) => s.ui.language);
  const collapsed = useSelector((s: RootState) => s.ui.sidebarCollapsed);
  const isAuthenticated = useSelector((s: RootState) => s.ui.isAuthenticated);

  useRealtime(isAuthenticated);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      dispatch(logoutUser());
      return;
    }
    let cancelled = false;
    fetchMeRequest()
      .then((res) => {
        if (!cancelled) {
          dispatch(setCurrentUser(res.user));
          void apiFetch<{ unreadCount?: number }>('/api/notifications')
            .then((n) => {
              if (!cancelled && typeof n.unreadCount === 'number') {
                dispatch(setUnreadNotifications(n.unreadCount));
              }
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof AuthExpiredError) {
          clearStoredToken();
          dispatch(logoutUser());
        }
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, isAuthenticated]);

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
        {isAuthenticated && <SidebarNav />}
        {isAuthenticated && <MobileTopBar />}

        <main
          className={
            isAuthenticated
              ? `pb-24 md:pb-8 transition-[padding] duration-200 ${
                  collapsed ? 'md:ps-[72px]' : 'md:ps-[72px] xl:ps-[228px]'
                }`
              : ''
          }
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
                <Route
                  path="/login"
                  element={isAuthenticated ? <Navigate to="/" replace /> : <AuthPage />}
                />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <HomeFeedPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/search"
                  element={
                    <ProtectedRoute>
                      <SearchPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/reels"
                  element={
                    <ProtectedRoute>
                      <ReelsPage />
                    </ProtectedRoute>
                  }
                />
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
                <Route
                  path="/profile/:username"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/saved"
                  element={
                    <ProtectedRoute>
                      <SavedPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings/account"
                  element={
                    <ProtectedRoute>
                      <SwayaAccountPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings/account/:subview"
                  element={
                    <ProtectedRoute>
                      <SwayaAccountPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings/stories"
                  element={
                    <ProtectedRoute>
                      <StorySettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings/:section"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="*"
                  element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />}
                />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>

        {isAuthenticated && <BottomNav />}
        {isAuthenticated && <ModalPortalHost />}
        <ToastHost />
      </div>
    </BrowserRouter>
  );
};

export default App;
