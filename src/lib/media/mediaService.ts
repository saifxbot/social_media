import { hostbrrDelete } from './hostbrrStorage';
import { isLibraryVideoPath, libraryMediaId, mediaBaseUrl, mediaIdForPath, tieredPathFromUrl } from './tiering';

/*
 * Client for the media Worker (services/media-tiering/media-worker). Server side only:
 * it holds MEDIA_API_KEY. No `server-only` import, because the BullMQ video worker runs
 * this outside Next.
 */

const REQUEST_TIMEOUT_MS = 5_000;

/**
 * New uploads go to HostBrr only when the flag is on and everything it needs is set.
 * Files already stored under `media/` keep being served whatever the flag says.
 */
export function isMediaTieringEnabled(): boolean {
  return (
    process.env.MEDIA_TIERING_ENABLED === 'true' &&
    Boolean(
      mediaBaseUrl() &&
        process.env.MEDIA_API_KEY &&
        process.env.HOSTBRR_SFTP_HOST &&
        process.env.HOSTBRR_SFTP_USER &&
        process.env.HOSTBRR_SFTP_HOST_FINGERPRINT &&
        process.env.HOSTBRR_VAULT_DIR,
    )
  );
}

async function callWorker(apiPath: string, init: RequestInit): Promise<Response> {
  const base = mediaBaseUrl();
  const key = process.env.MEDIA_API_KEY;
  if (!base || !key) throw new Error('MEDIA_BASE_URL and MEDIA_API_KEY must be set');
  return fetch(`${base}${apiPath}`, {
    ...init,
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

/** Tells the media Worker about a file now on HostBrr. It is served from there until enough viewers watch it (the Worker's POLICY). */
export async function registerMedia(
  remotePath: string,
  file: { sizeBytes: number; durationSec: number | null; publishedAt: Date },
): Promise<void> {
  const res = await callWorker(`/api/videos/${mediaIdForPath(remotePath)}`, {
    method: 'PUT',
    body: JSON.stringify({
      box: process.env.MEDIA_HOSTBRR_BOX || 'box1',
      path: remotePath,
      sizeBytes: file.sizeBytes,
      durationSec: file.durationSec && file.durationSec > 0 ? file.durationSec : null,
      publishedAt: file.publishedAt.toISOString(),
    }),
  });
  if (!res.ok) throw new Error(`Media Worker refused ${remotePath}: ${res.status} ${await res.text()}`);
}

/**
 * Removes tiered files everywhere: their R2 copies and registrations, then the HostBrr masters
 * (one SFTP session). The Worker only deletes a registration made for that same path, so a
 * file whose name maps to the same media id (`a.mp4`, `a.webm`) can't take another with it.
 */
export async function deleteTieredMedia(remotePaths: string | string[]): Promise<void> {
  const paths = typeof remotePaths === 'string' ? [remotePaths] : remotePaths;
  await Promise.all(
    paths.map(async (remotePath) => {
      let id: string;
      try {
        id = mediaIdForPath(remotePath);
      } catch {
        return; // a name too long for a media id was never registered
      }
      const res = await callWorker(`/api/videos/${id}?path=${encodeURIComponent(remotePath)}`, { method: 'DELETE' });
      // 404: not registered. 409: the id belongs to another file, which stays registered.
      if (!res.ok && res.status !== 404 && res.status !== 409) {
        throw new Error(`Media Worker could not delete ${remotePath}: ${res.status}`);
      }
    }),
  );
  await hostbrrDelete(paths);
}

/**
 * Registers a library video with the media Worker unless it is registered already (`?ifAbsent=1`:
 * one INSERT that does nothing for a known id, so a second call never writes or resets anything).
 * Library videos stay where the import put them, in the HostBrr public folder, fetched from the video files hostname (the Worker's `library` box).
 * Returns whether the video is registered now.
 */
export async function registerLibraryVideo(
  remotePath: string,
  file: { sizeBytes: number; durationSec: number | null; publishedAt: Date },
): Promise<boolean> {
  const res = await callWorker(`/api/videos/${libraryMediaId(remotePath)}?ifAbsent=1`, {
    method: 'PUT',
    body: JSON.stringify({
      box: 'library',
      path: remotePath,
      sizeBytes: file.sizeBytes,
      durationSec: file.durationSec && file.durationSec > 0 ? file.durationSec : null,
      publishedAt: file.publishedAt.toISOString(),
    }),
  });
  if (res.ok) return true;
  console.warn(`[media] could not register library video ${remotePath}: ${res.status}`);
  return false;
}

export interface ReportOptions {
  /**
   * Called once when the Worker doesn't know a library video yet (its first watch). Registers it
   * and returns whether it is registered now; the report is then sent again.
   */
  registerLibraryVideo?: (remotePath: string) => Promise<boolean>;
}

/**
 * Forwards the seconds a viewer has watched of a tiered video (`src` is the URL the player
 * is playing, on the media domain or the fallback zone) so popular videos get promoted to
 * R2. Never throws and ignores non-tiered URLs: tracking must not break its caller.
 * A library video the Worker doesn't know yet is registered first (`options`).
 */
export async function reportTieredView(
  src: unknown,
  viewer: string,
  watchedSeconds: number,
  options: ReportOptions = {},
): Promise<void> {
  if (typeof src !== 'string' || !process.env.MEDIA_API_KEY) return;
  const remotePath = tieredPathFromUrl(src);
  if (!remotePath || !(watchedSeconds >= 0)) return;
  try {
    const send = () =>
      callWorker('/api/views/report', {
        method: 'POST',
        body: JSON.stringify({ path: remotePath, viewer, watchedSeconds }),
      });
    let res = await send();
    if (res.status === 404 && options.registerLibraryVideo && isLibraryVideoPath(remotePath)) {
      if (await options.registerLibraryVideo(remotePath)) res = await send();
    }
    if (!res.ok && res.status !== 404) console.warn(`[media] view report for ${remotePath} answered ${res.status}`);
    if (process.env.MEDIA_VIEW_DEBUG === 'true') await logViewDebug(res, remotePath, viewer, watchedSeconds);
  } catch (err) {
    console.warn('[media] view report failed:', err instanceof Error ? err.message : err);
  }
}

/**
 * Debug only (MEDIA_VIEW_DEBUG=true): prints what the Worker did with a view report, so the
 * 1st / 2nd / 3rd viewer and the HostBrr -> R2 promotion can be followed in the app terminal.
 */
async function logViewDebug(res: Response, remotePath: string, viewer: string, watchedSeconds: number): Promise<void> {
  try {
    const who = viewer.length > 12 ? `${viewer.slice(0, 12)}…` : viewer;
    const report = (await res.json().catch(() => ({}))) as { counted?: boolean; reason?: string };
    const id = isLibraryVideoPath(remotePath) ? libraryMediaId(remotePath) : mediaIdForPath(remotePath);
    const info = await callWorker(`/api/videos/${id}`, { method: 'GET' });
    const video = (await info.json().catch(() => ({}))) as {
      tier?: string;
      viewersInWindow?: number;
      meaningfulViewsInWindow?: number;
      r2Key?: string | null;
      lastError?: string | null;
    };
    const counted = report.counted ? 'counted' : `NOT counted (${report.reason ?? 'capped'})`;
    console.log(
      `[media-view] viewer ${who} watched ${watchedSeconds}s of ${remotePath}: ${counted} | ` +
        `viewers ${video.viewersInWindow ?? '?'}/3, meaningful views ${video.meaningfulViewsInWindow ?? '?'} | ` +
        `tier ${video.tier ?? '?'}${video.r2Key ? ` (R2: ${video.r2Key})` : ''}` +
        (video.lastError ? ` | lastError: ${video.lastError}` : ''),
    );
    if (video.tier === 'promoting') console.log(`[media-view] >>> ${remotePath} is being copied from HostBrr to R2 now`);
    if (video.tier === 'hot') console.log(`[media-view] >>> ${remotePath} is HOT: served from R2`);
  } catch (err) {
    console.warn('[media-view] debug log failed:', err instanceof Error ? err.message : err);
  }
}
