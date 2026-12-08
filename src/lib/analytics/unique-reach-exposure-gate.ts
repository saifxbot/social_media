import { CONTENT_TYPE, EVENTS, THRESHOLDS, type ContentExposedProps, type ContentSource } from '@/lib/analytics-events';

export function buildContentExposureEvent(input: {
  contentId: string | number;
  contentType: typeof CONTENT_TYPE.POST | typeof CONTENT_TYPE.VIDEO;
  viewerId: string;
  creatorId?: string | null;
  contentSource: ContentSource;
  exposureId?: string;
}) {
  if (!input.viewerId.trim() || !String(input.contentId).trim()) return null;
  return {
    event_name: EVENTS.CONTENT_EXPOSED,
    user_id: input.viewerId,
    content_id: String(input.contentId),
    creator_id: input.creatorId,
    properties: {
      ...(input.exposureId ? { exposure_id: input.exposureId } : {}),
      object_type: input.contentType,
      content_source: input.contentSource,
      ...(input.exposureId ? { exposure_id: input.exposureId } : {}),
      visible_ms: THRESHOLDS.UNIQUE_REACH_VISIBLE_MS,
      min_viewport_ratio: THRESHOLDS.UNIQUE_REACH_VIEWPORT_RATIO,
      metric_version: 1,
    } satisfies ContentExposedProps,
  };
}

/** One continuous foreground exposure per mounted content card or video. */
export class UniqueReachExposureGate {
  private visibleSince: number | null = null;
  private emitted = false;

  update(eligible: boolean, nowMs: number): boolean {
    if (this.emitted) return false;
    if (!Number.isFinite(nowMs)) return false;
    if (!eligible) {
      this.visibleSince = null;
      return false;
    }
    if (this.visibleSince === null) this.visibleSince = nowMs;
    if (nowMs - this.visibleSince < THRESHOLDS.UNIQUE_REACH_VISIBLE_MS) return false;
    this.emitted = true;
    return true;
  }

  remainingMs(nowMs: number): number | null {
    if (this.emitted || this.visibleSince === null || !Number.isFinite(nowMs)) return null;
    return Math.max(0, THRESHOLDS.UNIQUE_REACH_VISIBLE_MS - (nowMs - this.visibleSince));
  }
}
