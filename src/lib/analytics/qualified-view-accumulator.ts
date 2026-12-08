import { THRESHOLDS } from '@/lib/analytics-events';

export function isQualifiedPlaybackActive({
  tabVisible,
  viewportRatio,
  paused,
  ended,
  seeking,
  readyState,
}: {
  tabVisible: boolean;
  viewportRatio: number;
  paused: boolean;
  ended: boolean;
  seeking: boolean;
  readyState: number;
}): boolean {
  return (
    tabVisible &&
    viewportRatio >= THRESHOLDS.QUALIFIED_VIEW_VIEWPORT_RATIO &&
    !paused &&
    !ended &&
    !seeking &&
    readyState >= 2 // HTMLMediaElement.HAVE_CURRENT_DATA
  );
}

/** One result per mounted playback. Large timer gaps are not assumed to be watched time. */
export class QualifiedViewAccumulator {
  private activeMs = 0;
  private emitted = false;

  tick(deltaMs: number, active: boolean): boolean {
    if (!active || !Number.isFinite(deltaMs) || deltaMs <= 0) return false;
    this.activeMs += Math.min(deltaMs, 500);
    if (this.emitted || this.activeMs < THRESHOLDS.QUALIFIED_VIEW_MS) return false;
    this.emitted = true;
    return true;
  }

  get watchedMs(): number {
    return Math.round(this.activeMs);
  }
}
