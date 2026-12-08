import { useQuery } from '@tanstack/react-query';
import { FEATURE_FLAG_DEFAULTS, type FeatureFlagKey, type FeatureFlagState } from '@/lib/featureFlagKeys';

const DEFAULT_STATE = Object.fromEntries(
  Object.entries(FEATURE_FLAG_DEFAULTS).map(([key, { isEnabled }]) => [key, isEnabled]),
) as FeatureFlagState;

/**
 * Admin-managed feature flags for hiding switched-off features in the UI. Until the
 * flags load (or if the request fails) every feature counts as enabled, matching the
 * server's default; the API still rejects a disabled feature either way.
 */
export function useFeatureFlags(): FeatureFlagState {
  const { data } = useQuery<FeatureFlagState>({
    queryKey: ['feature-flags'],
    queryFn: async () => {
      const res = await fetch('/api/feature-flags');
      if (!res.ok) throw new Error('Failed to load feature flags');
      return res.json();
    },
    staleTime: 30_000,
  });
  return data ?? DEFAULT_STATE;
}

export function useFeatureFlag(key: FeatureFlagKey): boolean {
  return useFeatureFlags()[key];
}
