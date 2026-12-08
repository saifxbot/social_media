import { THRESHOLDS } from '@/lib/analytics-events';

/** Send cumulative progress at qualification, every 5s, and on playback interruptions. */
export class QualifiedWatchTimeReporter {
  private lastReportedMs = 0;

  shouldReport(watchedMs: number, force = false): boolean {
    if (
      !Number.isSafeInteger(watchedMs) ||
      watchedMs < THRESHOLDS.QUALIFIED_VIEW_MS ||
      watchedMs <= this.lastReportedMs ||
      (!force && this.lastReportedMs > 0 && watchedMs - this.lastReportedMs < 5000)
    ) {
      return false;
    }
    this.lastReportedMs = watchedMs;
    return true;
  }
}
