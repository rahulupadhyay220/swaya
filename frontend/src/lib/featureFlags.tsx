import React, { createContext, useContext } from 'react';

export type FeatureFlagName =
  | 'new_posts_pill'
  | 'abr_hls_reels'
  | 'story_ring_animations'
  | 'realtime_typing_indicators';

const DEFAULT_FLAGS: Record<FeatureFlagName, boolean> = {
  new_posts_pill: true,
  abr_hls_reels: true,
  story_ring_animations: true,
  realtime_typing_indicators: true,
};

const FeatureFlagContext = createContext<Record<FeatureFlagName, boolean>>(DEFAULT_FLAGS);

export function FeatureFlagProvider({
  children,
  overrides,
}: {
  children: React.ReactNode;
  overrides?: Partial<Record<FeatureFlagName, boolean>>;
}) {
  return (
    <FeatureFlagContext.Provider value={{ ...DEFAULT_FLAGS, ...overrides }}>
      {children}
    </FeatureFlagContext.Provider>
  );
}

export function useFeatureFlag(name: FeatureFlagName): boolean {
  const flags = useContext(FeatureFlagContext);
  return flags[name] ?? false;
}

export function FeatureFlag({
  name,
  children,
  fallback = null,
}: {
  name: FeatureFlagName;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const enabled = useFeatureFlag(name);
  return <>{enabled ? children : fallback}</>;
}
