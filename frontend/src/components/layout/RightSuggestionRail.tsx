import React from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { BadgeCheck } from 'lucide-react';
import { FOLLOW_USER, GET_SUGGESTED_USERS } from '@/graphql/operations';
import { addToast } from '@/store/uiSlice';
import type { AppDispatch, RootState } from '@/store';
import type { UserSummary } from '@/types/social';

export const RightSuggestionRail: React.FC = React.memo(() => {
  const { t } = useTranslation();
  const dispatch = useDispatch<AppDispatch>();
  const currentUser = useSelector((s: RootState) => s.ui.currentUser);
  const { data } = useQuery<{ suggestedUsers: UserSummary[] }>(GET_SUGGESTED_USERS);
  const [followUser] = useMutation(FOLLOW_USER);

  const handleFollow = async (user: UserSummary) => {
    try {
      await followUser({
        variables: { userId: user.id },
        optimisticResponse: {
          followUser: {
            __typename: 'User',
            id: user.id,
            isFollowing: !user.isFollowing,
          },
        },
      });
    } catch {
      dispatch(addToast({ message: 'Failed to update follow status', variant: 'error' }));
    }
  };

  return (
    <aside className="hidden xl:block w-[320px] shrink-0 pt-6 ps-8">
      {currentUser && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.username}
              className="h-11 w-11 rounded-full object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{currentUser.username}</p>
              <p className="truncate text-xs text-[var(--sw-text-secondary)]">{currentUser.fullName}</p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[var(--sw-accent)]">Switch</span>
        </div>
      )}

      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold text-[var(--sw-text-secondary)]">
            {t('feed.suggestedForYou')}
          </span>
          <span className="text-xs font-semibold hover:text-[var(--sw-text-secondary)] cursor-pointer">
            {t('feed.seeAll')}
          </span>
        </div>

        <div className="space-y-3">
          {(data?.suggestedUsers ?? []).slice(0, 5).map((user) => (
            <div key={user.id} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="h-9 w-9 rounded-full object-cover"
                  loading="lazy"
                />
                <div className="min-w-0">
                  <p className="flex items-center gap-1 truncate text-sm font-semibold">
                    <span className="truncate">{user.username}</span>
                    {user.isVerified && (
                      <BadgeCheck className="h-4 w-4 shrink-0 fill-[var(--sw-verified)] text-white" />
                    )}
                  </p>
                  <p className="truncate text-xs text-[var(--sw-text-secondary)]">{user.fullName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleFollow(user)}
                className={`text-xs font-semibold transition-colors ${user.isFollowing
                  ? 'text-[var(--sw-text-secondary)]'
                  : 'text-[var(--sw-accent)] hover:text-[var(--sw-accent-hover)]'
                  }`}
              >
                {user.isFollowing ? t('feed.following') : t('feed.follow')}
              </button>
            </div>
          ))}
        </div>
      </div>

      <footer className="mt-8 text-[11px] leading-relaxed text-[var(--sw-text-muted)]">
        About · Help · Press · API · Jobs · Privacy · Terms · Locations · Language
        <div className="mt-3 uppercase tracking-wider">© {new Date().getFullYear()} SWAYA</div>
      </footer>
    </aside>
  );
});
RightSuggestionRail.displayName = 'RightSuggestionRail';
