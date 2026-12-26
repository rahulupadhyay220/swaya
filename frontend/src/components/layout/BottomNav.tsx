import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  House,
  MagnifyingGlass,
  PlusCircle,
  MonitorPlay,
  Bell,
  PaperPlaneTilt,
  List,
} from '@phosphor-icons/react';
import { pushModal } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';

export const MobileTopBar: React.FC = React.memo(() => {
  const unreadNotifications = useSelector((s: RootState) => s.ui.unreadNotifications);
  const unreadMessages = useSelector((s: RootState) => s.ui.unreadMessages);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--sw-border)] swaya-glass px-4 md:hidden">
      <NavLink to="/" className="flex items-center">
        <img src="/wordmark.jpg" alt="SWAYA" className="h-9 w-32 rounded-lg bg-white object-contain px-1.5 py-0.5" />
      </NavLink>
      <div className="flex items-center gap-2.5">
        <NavLink
          to="/notifications"
          className="relative p-1.5 text-[var(--sw-text)]"
          aria-label="Notifications"
        >
          <Bell size={22} weight="regular" />
          {unreadNotifications > 0 && (
            <span className="absolute end-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sw-like)] px-1 text-[10px] font-bold text-white">
              {unreadNotifications}
            </span>
          )}
        </NavLink>
        <NavLink to="/messages" className="relative p-1.5 text-[var(--sw-text)]" aria-label="Direct Messages">
          <PaperPlaneTilt size={22} weight="regular" />
          {unreadMessages > 0 && (
            <span className="absolute end-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--sw-like)] px-1 text-[10px] font-bold text-white">
              {unreadMessages}
            </span>
          )}
        </NavLink>
        <NavLink to="/settings" className="p-1.5 text-[var(--sw-text)]" aria-label="More">
          <List size={22} weight="regular" />
        </NavLink>
      </div>
    </header>
  );
});
MobileTopBar.displayName = 'MobileTopBar';

export const BottomNav: React.FC = React.memo(() => {
  const dispatch = useDispatch<AppDispatch>();
  const location = useLocation();
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);

  return (
    <nav className="fixed bottom-3 inset-x-4 z-30 flex h-14 items-center justify-around rounded-2xl border border-[var(--sw-border)] swaya-glass px-2 shadow-2xl md:hidden">
      <NavLink
        to="/"
        aria-label="Home"
        className="p-2 text-[var(--sw-text)]"
      >
        <House size={22} weight={location.pathname === '/' ? 'fill' : 'regular'} />
      </NavLink>
      <NavLink
        to="/search"
        aria-label="Search"
        className="p-2 text-[var(--sw-text)]"
      >
        <MagnifyingGlass size={22} weight={location.pathname === '/search' ? 'fill' : 'regular'} />
      </NavLink>
      <button
        type="button"
        onClick={() => dispatch(pushModal({ type: 'createPost' }))}
        aria-label="Create post"
        className="p-2 text-[var(--sw-accent)]"
      >
        <PlusCircle size={26} weight="fill" />
      </button>
      <NavLink
        to="/reels"
        aria-label="Reels"
        className="p-2 text-[var(--sw-text)]"
      >
        <MonitorPlay size={22} weight={location.pathname === '/reels' ? 'fill' : 'regular'} />
      </NavLink>
      <NavLink to="/profile" aria-label="Profile" className="p-1.5">
        {currentUser?.avatarUrl ? (
          <img
            src={currentUser.avatarUrl}
            alt={currentUser.username}
            className={`h-6 w-6 rounded-full object-cover ${location.pathname === '/profile' ? 'ring-2 ring-[var(--sw-accent)]' : ''
              }`}
          />
        ) : (
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--sw-surface-elevated)] text-[10px] font-semibold uppercase text-[var(--sw-text)]">
            {currentUser?.username?.[0] ?? 'S'}
          </div>
        )}
      </NavLink>
    </nav>
  );
});
BottomNav.displayName = 'BottomNav';
