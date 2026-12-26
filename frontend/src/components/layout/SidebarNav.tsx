import React, { useCallback } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  House,
  MagnifyingGlass,
  MonitorPlay,
  PaperPlaneTilt,
  Bell,
  PlusCircle,
  GearSix,
  List,
  BookmarkSimple,
  Flag,
  ClockCounterClockwise,
  SidebarSimple,
  SignOut,
} from '@phosphor-icons/react';
import { apolloClient } from '@/graphql/apolloClient';
import { clearStoredToken, logoutRequest } from '@/lib/apiClient';
import { addToast, logoutUser, pushModal, toggleSidebarCollapsed } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

export const SidebarNav: React.FC = React.memo(() => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const location = useLocation();
  const navigate = useNavigate();
  const collapsed = useSelector((s: RootState) => s.ui.sidebarCollapsed);
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);
  const unreadNotifications = useSelector((s: RootState) => s.ui.unreadNotifications);
  const unreadMessages = useSelector((s: RootState) => s.ui.unreadMessages);

  const handleLogout = useCallback(async () => {
    await logoutRequest();
    clearStoredToken();
    await apolloClient.clearStore().catch(() => undefined);
    dispatch(logoutUser());
    dispatch(addToast({ message: 'Signed out', variant: 'info' }));
    navigate('/login', { replace: true });
  }, [dispatch, navigate]);

  const openCreate = useCallback(() => {
    dispatch(pushModal({ type: 'createPost' }));
  }, [dispatch]);

  const navItems = [
    { to: '/', label: t('nav.home'), icon: House },
    { to: '/search', label: t('nav.search'), icon: MagnifyingGlass },
    { to: '/reels', label: t('nav.reels'), icon: MonitorPlay },
    { to: '/messages', label: t('nav.messages'), icon: PaperPlaneTilt, badge: unreadMessages },
  ];

  return (
    <aside
      className={`hidden md:flex fixed inset-y-0 start-0 z-30 flex-col justify-between border-e border-[var(--sw-border)] bg-[var(--sw-bg)]/95 backdrop-blur-md px-3 py-6 transition-[width] duration-200 ${collapsed ? 'w-[72px]' : 'w-[72px] xl:w-[228px]'
        }`}
    >
      {/* Top Wordmark + Nav */}
      <div className="flex flex-col gap-6">
        <div className="flex items-center justify-between px-2.5">
          <NavLink
            to="/"
            className="flex items-center gap-2.5"
          >
            {collapsed ? (
              <img src="/logo.jpg" alt="SWAYA" className="h-8 w-8 shrink-0 rounded-xl bg-white object-contain p-0.5" />
            ) : (
              <>
                <img src="/logo.jpg" alt="SWAYA" className="xl:hidden h-8 w-8 shrink-0 rounded-xl bg-white object-contain p-0.5" />
                <img src="/wordmark.jpg" alt="SWAYA" className="hidden xl:block h-10 w-36 rounded-xl bg-white object-contain px-2 py-1" />
              </>
            )}
          </NavLink>

          <button
            type="button"
            onClick={() => dispatch(toggleSidebarCollapsed())}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden xl:flex h-7 w-7 items-center justify-center rounded-lg text-[var(--sw-text-muted)] transition-colors hover:bg-[var(--sw-surface-hover)] hover:text-[var(--sw-text)]"
          >
            <SidebarSimple size={18} weight="regular" />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-[14px] transition-colors ${active
                  ? 'bg-[var(--sw-surface-hover)] font-semibold text-[var(--sw-text)]'
                  : 'font-normal text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]/60 hover:text-[var(--sw-text)]'
                  }`}
              >
                <span className="flex items-center gap-3.5">
                  <Icon
                    size={21}
                    weight={active ? 'fill' : 'regular'}
                    className={`shrink-0 transition-transform duration-150 group-hover:scale-105 ${active ? 'text-[var(--sw-sky)]' : ''
                      }`}
                  />
                  {!collapsed && <span className="hidden xl:inline truncate">{item.label}</span>}
                </span>

                {item.badge && item.badge > 0 ? (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sw-like)] px-1.5 text-[11px] font-semibold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            );
          })}

          <NavLink
            to="/notifications"
            className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-[14px] transition-colors ${location.pathname === '/notifications'
              ? 'bg-[var(--sw-surface-hover)] font-semibold text-[var(--sw-text)]'
              : 'text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]/60 hover:text-[var(--sw-text)]'
              }`}
          >
            <span className="flex items-center gap-3.5">
              <Bell
                size={21}
                weight={location.pathname === '/notifications' ? 'fill' : 'regular'}
                className="shrink-0 transition-transform duration-150 group-hover:scale-105"
              />
              {!collapsed && <span className="hidden xl:inline truncate">{t('nav.notifications')}</span>}
            </span>
            {unreadNotifications > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--sw-like)] px-1.5 text-[11px] font-semibold text-white">
                {unreadNotifications}
              </span>
            )}
          </NavLink>

          <button
            type="button"
            onClick={openCreate}
            className="group flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-[14px] text-[var(--sw-text-secondary)] transition-colors hover:bg-[var(--sw-surface-hover)]/60 hover:text-[var(--sw-text)]"
          >
            <PlusCircle size={21} weight="regular" className="shrink-0 transition-transform duration-150 group-hover:scale-105" />
            {!collapsed && <span className="hidden xl:inline truncate">{t('nav.create')}</span>}
          </button>
        </nav>
      </div>

      {/* Bottom Profile & More Hamburger Menu */}
      <div className="flex flex-col gap-1">
        <NavLink
          to="/profile"
          className={`group flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors ${location.pathname === '/profile'
            ? 'bg-[var(--sw-surface-hover)]'
            : 'hover:bg-[var(--sw-surface-hover)]/60'
            }`}
        >
          <div className="relative shrink-0">
            <img
              src={currentUser?.avatarUrl || 'https://api.dicebear.com/9.x/initials/svg?seed=SW'}
              alt={currentUser?.username || 'profile'}
              className="h-7 w-7 rounded-full object-cover"
            />
            <span className="absolute bottom-0 end-0 h-2 w-2 rounded-full ring-2 ring-[var(--sw-bg)] bg-[var(--sw-online)]" />
          </div>
          {!collapsed && (
            <div className="hidden xl:block min-w-0">
              <p className="truncate text-[13px] font-semibold text-[var(--sw-text)] leading-tight">
                {currentUser?.fullName || 'Loading...'}
              </p>
              <p className="truncate text-[11px] text-[var(--sw-text-muted)]">
                @{currentUser?.username || '...'}
              </p>
            </div>
          )}
        </NavLink>

        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              aria-label="More"
              className={`group flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-[14px] transition-colors ${
                location.pathname.startsWith('/settings')
                  ? 'bg-[var(--sw-surface-hover)] font-semibold text-[var(--sw-text)]'
                  : 'text-[var(--sw-text-secondary)] hover:bg-[var(--sw-surface-hover)]/60 hover:text-[var(--sw-text)]'
              }`}
            >
              <List size={21} weight="bold" className="shrink-0" />
              {!collapsed && <span className="hidden xl:inline truncate">More</span>}
            </button>
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              side="top"
              align="start"
              sideOffset={8}
              className="z-50 w-60 rounded-2xl border border-[var(--sw-border)] bg-[var(--sw-surface)] p-1.5 text-[13px] text-[var(--sw-text)] shadow-2xl"
            >
              <DropdownMenu.Item
                onSelect={() => navigate('/settings')}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-[var(--sw-surface-hover)]"
              >
                <GearSix size={18} />
                <span>Settings</span>
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => navigate('/saved')}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-[var(--sw-surface-hover)]"
              >
                <BookmarkSimple size={18} />
                <span>Saved</span>
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() => navigate('/settings/story')}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-[var(--sw-surface-hover)]"
              >
                <ClockCounterClockwise size={18} />
                <span>Story &amp; archive settings</span>
              </DropdownMenu.Item>
              <DropdownMenu.Item
                onSelect={() =>
                  dispatch(addToast({ message: 'Thanks — report feedback sent to SWAYA.', variant: 'info' }))
                }
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-[var(--sw-surface-hover)]"
              >
                <Flag size={18} />
                <span>Report a problem</span>
              </DropdownMenu.Item>

              <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--sw-border)]" />

              <DropdownMenu.Item
                onSelect={() => void handleLogout()}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-rose-400 outline-none hover:bg-rose-500/10"
              >
                <SignOut size={18} />
                <span>Log out</span>
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </aside>
  );
});
SidebarNav.displayName = 'SidebarNav';
