/** Matches one actual video play to one eligible feed impression, in either order. */
export class FeedPlayImpressionGate {
  private exposureId: string | null = null;
  private played = false;
  private emitted = false;

  recordExposure(exposureId: string): string | null {
    if (!exposureId.trim() || this.exposureId) return null;
    this.exposureId = exposureId;
    return this.claim();
  }

  recordPlay(): string | null {
    this.played = true;
    return this.claim();
  }

  reset(): void {
    this.exposureId = null;
    this.played = false;
    this.emitted = false;
  }

  private claim(): string | null {
    if (this.emitted || !this.played || !this.exposureId) return null;
    this.emitted = true;
    return this.exposureId;
  }
}
