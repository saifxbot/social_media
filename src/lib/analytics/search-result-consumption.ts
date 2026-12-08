import { EVENTS, type SearchPerformedProps, type SearchResultConsumedProps } from '@/lib/analytics-events';
import { trackEvent } from '@/lib/event-tracker';

const STORAGE_KEY = 'analytics_pending_search_result_v1';
export const SEARCH_CONSUMPTION_MS = 30_000;
export const SEARCH_OUTCOME_MS = 10 * 60_000;

type ResultType = SearchResultConsumedProps['result_type'];
type Pending = {
  searchId: string;
  resultType: ResultType;
  resultContentId: string;
  context: SearchPerformedProps['context'];
  userId: string;
  clickedAtMs: number;
};

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function clearPending(target: Storage | null): void {
  try {
    target?.removeItem(STORAGE_KEY);
  } catch {
    // Browser storage can become unavailable after a navigation or policy change.
  }
}

export function rememberSearchResultClick(input: Pending): void {
  const target = storage();
  if (!target || !input.userId || !input.searchId || !input.resultContentId || !Number.isFinite(input.clickedAtMs))
    return;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(input));
  } catch {
    // Search navigation must continue if browser storage is unavailable.
  }
}

export function getPendingSearchResult(
  userId: string | null | undefined,
  resultType: ResultType,
  resultContentId: string | number,
  nowMs = Date.now(),
): Pending | null {
  const target = storage();
  if (!target || !userId || !Number.isFinite(nowMs)) return null;
  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw) as Pending;
    if (
      !pending ||
      typeof pending.searchId !== 'string' ||
      !pending.searchId ||
      typeof pending.userId !== 'string' ||
      typeof pending.resultContentId !== 'string' ||
      !pending.resultContentId ||
      (pending.resultType !== 'channel' && pending.resultType !== 'video') ||
      (pending.context !== 'channels_page' && pending.context !== 'feed_channels_page') ||
      typeof pending.clickedAtMs !== 'number' ||
      nowMs < pending.clickedAtMs ||
      nowMs - pending.clickedAtMs > SEARCH_OUTCOME_MS
    ) {
      clearPending(target);
      return null;
    }
    return pending.userId === userId &&
      pending.resultType === resultType &&
      pending.resultContentId === String(resultContentId)
      ? pending
      : null;
  } catch {
    clearPending(target);
    return null;
  }
}

/** Emit once only after the matching result has been actively consumed for 30 seconds. */
export function reportSearchResultConsumed(input: {
  userId: string | null | undefined;
  resultType: ResultType;
  resultContentId: string | number;
  activeConsumptionMs: number;
  nowMs?: number;
}): boolean {
  if (!Number.isFinite(input.activeConsumptionMs) || input.activeConsumptionMs < SEARCH_CONSUMPTION_MS) return false;
  const pending = getPendingSearchResult(input.userId, input.resultType, input.resultContentId, input.nowMs);
  if (!pending) return false;
  trackEvent({
    event_name: EVENTS.SEARCH_RESULT_CONSUMED,
    user_id: pending.userId,
    content_id: pending.resultContentId,
    properties: {
      search_id: pending.searchId,
      result_content_id: pending.resultContentId,
      result_type: pending.resultType,
      context: pending.context,
      active_consumption_ms: Math.floor(input.activeConsumptionMs),
      required_consumption_ms: SEARCH_CONSUMPTION_MS,
      metric_version: 1,
    } satisfies SearchResultConsumedProps,
  });
  clearPending(storage());
  return true;
}
