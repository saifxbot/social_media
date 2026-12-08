/** One successful initial frame per mounted video/content pair. */
export class VideoStartupAttempt {
  private startedAtMs: number | null = null;

  private finished = false;

  start(nowMs: number): boolean {
    if (this.finished || this.startedAtMs !== null || !Number.isFinite(nowMs) || nowMs < 0) return false;
    this.startedAtMs = nowMs;
    return true;
  }

  cancel(): void {
    this.startedAtMs = null;
  }

  complete(nowMs: number): number | null {
    if (this.finished || this.startedAtMs === null || !Number.isFinite(nowMs) || nowMs < this.startedAtMs) {
      return null;
    }
    const durationMs = Math.round(nowMs - this.startedAtMs);
    this.finished = true;
    this.startedAtMs = null;
    return durationMs;
  }
}
