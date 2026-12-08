const MATCH_WINDOW_MS = 10 * 60_000;
const latest = new Map<string, { exposureId: string; atMs: number }>();

function key(viewerId: string, postId: string | number): string {
  return `${viewerId}:${postId}`;
}

/** Keep only the latest eligible home-feed post exposure for action attribution. */
export function recordFeedPostExposure(
  viewerId: string,
  postId: string | number,
  exposureId: string,
  atMs = Date.now(),
): void {
  if (!viewerId || !String(postId) || !exposureId || !Number.isFinite(atMs)) return;
  if (latest.size >= 1000) {
    for (const [entryKey, item] of latest) {
      if (atMs - item.atMs > MATCH_WINDOW_MS) latest.delete(entryKey);
    }
    if (latest.size >= 1000) latest.delete(latest.keys().next().value!);
  }
  latest.set(key(viewerId, postId), { exposureId, atMs });
}

export function getRecentFeedPostExposure(
  viewerId: string | null | undefined,
  postId: string | number,
  atMs = Date.now(),
): string | null {
  if (!viewerId || !Number.isFinite(atMs)) return null;
  const item = latest.get(key(viewerId, postId));
  if (!item) return null;
  if (atMs < item.atMs || atMs - item.atMs > MATCH_WINDOW_MS) {
    latest.delete(key(viewerId, postId));
    return null;
  }
  return item.exposureId;
}

/** Test/logout cleanup; entries are scoped to a viewer and expire on read. */
export function clearFeedPostExposures(): void {
  latest.clear();
}
