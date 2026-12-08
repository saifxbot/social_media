/**
 * Feature flags the main app consumes from the admin panel's FeatureFlag table
 * (checklist item 4). A flag with no row yet counts as enabled, so a fresh
 * database behaves exactly like the platform did before flags existed; admins
 * switch a feature off by toggling its row.
 *
 * Client-safe: no server imports, so UI code, the admin screen and server code share it.
 */
export const FeatureFlagKey = {
  COMMENTS_ENABLED: 'COMMENTS_ENABLED',
  SHORT_VIDEOS_ENABLED: 'SHORT_VIDEOS_ENABLED',
  PRIVATE_MESSAGES_ENABLED: 'PRIVATE_MESSAGES_ENABLED',
  LIVE_STREAMING_ENABLED: 'LIVE_STREAMING_ENABLED',
} as const;

export type FeatureFlagKey = (typeof FeatureFlagKey)[keyof typeof FeatureFlagKey];

export type FeatureFlagState = Record<FeatureFlagKey, boolean>;

export const FEATURE_FLAG_DEFAULTS: Record<FeatureFlagKey, { isEnabled: boolean; description: string }> = {
  COMMENTS_ENABLED: { isEnabled: true, description: 'Comments on posts and videos, replies and live chat' },
  SHORT_VIDEOS_ENABLED: { isEnabled: true, description: 'Short videos: the Shorts rows, player and posting shorts' },
  PRIVATE_MESSAGES_ENABLED: { isEnabled: true, description: 'Sending direct messages between users' },
  LIVE_STREAMING_ENABLED: { isEnabled: true, description: 'Going live and watching live streams' },
};

export const ALL_FEATURE_FLAG_KEYS = Object.values(FeatureFlagKey);

/**
 * Every flag the main app consumes, merged with whatever rows are stored. Flags without a
 * row yet are listed with their defaults (they count as enabled until an admin toggles
 * them, which creates the row), so storing one flag never hides the others.
 */
export function withDefaultFeatureFlags<T extends { key: string }>(storedFlags: T[]) {
  const existingKeys = new Set(storedFlags.map((f) => f.key));
  const notYetStored = ALL_FEATURE_FLAG_KEYS.filter((key) => !existingKeys.has(key)).map((key) => ({
    id: null,
    key,
    isEnabled: FEATURE_FLAG_DEFAULTS[key].isEnabled,
    description: FEATURE_FLAG_DEFAULTS[key].description,
    rules: null,
    updatedBy: null,
    updatedAt: null,
  }));
  return [...storedFlags, ...notYetStored].sort((a, b) => a.key.localeCompare(b.key));
}
