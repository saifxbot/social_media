export type PlaybackQualityTotals = {
  playbackMs: number;
  rebufferMs: number;
};

type State = 'idle' | 'playing' | 'rebuffering';

/** Cumulative viewable playback and post-first-frame buffering for one mounted video. */
export class VideoRebufferAccumulator {
  private firstFrameSeen = false;
  private state: State = 'idle';
  private lastMs: number | null = null;
  private playbackMs = 0;
  private rebufferMs = 0;

  observeFirstFrame(nowMs: number): boolean {
    if (this.firstFrameSeen || !Number.isFinite(nowMs) || nowMs < 0) return false;
    this.firstFrameSeen = true;
    this.lastMs = nowMs;
    return true;
  }

  transition(next: State, nowMs: number): void {
    if (!this.firstFrameSeen || !Number.isFinite(nowMs) || nowMs < 0 || (this.lastMs !== null && nowMs < this.lastMs))
      return;
    this.settle(nowMs);
    this.state = next;
  }

  snapshot(nowMs: number): PlaybackQualityTotals | null {
    if (!this.firstFrameSeen || !Number.isFinite(nowMs) || nowMs < 0) return null;
    this.settle(nowMs);
    const playbackMs = Math.round(this.playbackMs);
    const rebufferMs = Math.round(this.rebufferMs);
    return playbackMs + rebufferMs > 0 ? { playbackMs, rebufferMs } : null;
  }

  get hasFirstFrame(): boolean {
    return this.firstFrameSeen;
  }

  private settle(nowMs: number): void {
    if (this.lastMs === null || nowMs < this.lastMs) return;
    const elapsed = nowMs - this.lastMs;
    if (this.state === 'playing') this.playbackMs += elapsed;
    if (this.state === 'rebuffering') this.rebufferMs += elapsed;
    this.lastMs = nowMs;
  }
}
