/** One attempt spans pauses and resumes; replay after an end creates a new attempt. */
export class WatchCompletionTracker {
  private playbackId: string | null = null;
  private completed = false;

  constructor(private readonly createId: () => string) {}

  start(): string | null {
    if (this.playbackId !== null) return null;
    this.playbackId = this.createId();
    this.completed = false;
    return this.playbackId;
  }

  progress(currentTime: number, duration: number, seeking = false): string | null {
    if (this.playbackId === null || this.completed || seeking) return null;
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime)) return null;
    if (currentTime / duration < 0.98) return null;
    this.completed = true;
    return this.playbackId;
  }

  end(): string | null {
    const completedId = this.playbackId !== null && !this.completed ? this.playbackId : null;
    this.reset();
    return completedId;
  }

  reset(): void {
    this.playbackId = null;
    this.completed = false;
  }
}
