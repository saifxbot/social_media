/**
 * Health check behind the app's automatic Cloudflare failover (see `tiering.ts`). It runs in
 * the app, not on Cloudflare, so it keeps working if the Cloudflare account itself is gone.
 *
 * Checks happen in the background while URLs are being built, at most once per interval.
 * Like the Worker's own R2 check, one bad answer doesn't move traffic: the target is marked
 * down after `failAfter` failed checks in a row and up again after `recoverAfter` good ones.
 *
 * No server-only imports: `tiering.ts` is bundled for the browser too (it never checks there).
 */

export interface MediaHealthOptions {
  /** URL to check, or null when there is nothing to check. */
  url: () => string | null;
  intervalMs?: number;
  timeoutMs?: number;
  failAfter?: number;
  recoverAfter?: number;
  /** What is being checked, for the log lines (default: media Worker). */
  label?: string;
  /** Whether an answer counts as healthy (default: any 2xx). */
  healthy?: (res: Response) => boolean;
  fetch?: typeof fetch;
  now?: () => number;
}

export interface MediaHealth {
  /** Whether the target is down; starts a background check when one is due. */
  isDown(): boolean;
  /** Runs a check now and records it. Resolves to whether the target answered 2xx. */
  check(): Promise<boolean>;
}

export function createMediaHealth({
  url,
  intervalMs = 30_000,
  timeoutMs = 3_000,
  failAfter = 3,
  recoverAfter = 10,
  label = 'media Worker',
  healthy = (res) => res.ok,
  fetch: fetchFn = (...args) => fetch(...args),
  now = Date.now,
}: MediaHealthOptions): MediaHealth {
  let down = false;
  let failures = 0;
  let successes = 0;
  let lastCheck = Number.NEGATIVE_INFINITY;
  let inFlight: Promise<boolean> | null = null;

  function record(ok: boolean) {
    failures = ok ? 0 : failures + 1;
    successes = ok ? successes + 1 : 0;
    if (!down && failures >= failAfter) {
      down = true;
      console.warn(`[media] ${label} failed ${failures} checks in a row: serving files from the fallback zone`);
    } else if (down && successes >= recoverAfter) {
      down = false;
      console.warn(`[media] ${label} healthy again: serving files through it`);
    }
  }

  async function check(): Promise<boolean> {
    const target = url();
    if (!target) return !down;
    lastCheck = now();
    let ok = false;
    try {
      const res = await fetchFn(target, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
      ok = healthy(res);
    } catch {
      ok = false;
    }
    record(ok);
    return ok;
  }

  return {
    isDown() {
      if (!inFlight && now() - lastCheck >= intervalMs) {
        inFlight = check().finally(() => {
          inFlight = null;
        });
      }
      return down;
    },
    check,
  };
}
