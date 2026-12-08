/**
 * Hot/cold video tiering (services/media-tiering). When MEDIA_TIERING_ENABLED is on, new
 * renditions are stored on the HostBrr box under `media/` and served through the media
 * Worker, which redirects each request to wherever the file lives right now: HostBrr,
 * Cloudflare R2 once the video is popular, or the Bunny failover.
 *
 * A tiered file's URL has the same shape as a Bunny URL, `<base>/<stored path>`, so code
 * that derives sibling renditions (`_720p` -> `_480p`) or strips the host back to the
 * stored path keeps working unchanged.
 *
 * If Cloudflare is unreachable, the same paths are served by the Bunny emergency zone
 * (MEDIA_FALLBACK_BASE_URL), which pulls them from HostBrr. The switch is automatic: the
 * server builds URLs on the fallback zone while its health check says the media Worker is
 * down, and the browser retries a video that fails to load there (`mediaWatcher.ts`).
 *
 * No server-only imports: client components resolve URLs through fileNameToUrl too.
 */
import { videoFilesBaseUrl } from '@/lib/storage/videoFiles';
import { VIDEO_RENDITIONS } from '@/lib/videoQuality';
import { createMediaHealth } from './mediaHealth';

const TIERED_PREFIX = 'media/';

/**
 * A tiered file is one video file directly under media/. Paths can come from post data the
 * client sent, so anything else (`..`, sub-folders, odd characters, other file types) is never
 * treated as tiered: it is never sent to the box over SFTP or deleted there.
 */
const TIERED_PATH_RE = /^media\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,200}\.(?:mp4|m4v|mov|webm|mkv)$/i;

export function isTieredPath(fileName: string): boolean {
  return TIERED_PATH_RE.test(fileName);
}

const RENDITION_RE = new RegExp(`^media/(.+)_(${VIDEO_RENDITIONS.map((r) => r.label).join('|')})\\.mp4$`);

/**
 * The files that belong together with a tiered file: every rendition of the same upload
 * (`media/<base>_1080p.mp4` ... `_360p.mp4`), or just the file itself (a migrated original).
 * They are kept, or deleted, together: only some renditions are referenced in the database.
 */
export function renditionFamily(fileName: string): string[] {
  const match = RENDITION_RE.exec(fileName);
  return match ? VIDEO_RENDITIONS.map((r) => `media/${match[1]}_${r.label}.mp4`) : [fileName];
}

function trimBase(url: string | undefined): string | null {
  return url ? url.replace(/\/+$/, '') : null;
}

/** MEDIA_BASE_URL on the server, NEXT_PUBLIC_MEDIA_BASE_URL in the browser (same value). */
export function mediaBaseUrl(): string | null {
  return trimBase(process.env.MEDIA_BASE_URL || process.env.NEXT_PUBLIC_MEDIA_BASE_URL);
}

/** The Bunny emergency zone (same paths, pulled from HostBrr), or null when there is none. */
export function mediaFallbackBaseUrl(): string | null {
  return trimBase(process.env.MEDIA_FALLBACK_BASE_URL || process.env.NEXT_PUBLIC_MEDIA_FALLBACK_BASE_URL);
}

const workerHealth = createMediaHealth({
  url: () => {
    const base = mediaBaseUrl();
    return base ? `${base}/healthz` : null;
  },
});

/**
 * Whether new URLs should point at the fallback zone. MEDIA_FAILOVER=auto (default) follows
 * the health check, `on` forces the fallback (failover drills), `off` never uses it. The
 * browser never checks; it retries failed videos instead.
 */
export function mediaWorkerDown(): boolean {
  if (typeof window !== 'undefined' || !mediaFallbackBaseUrl()) return false;
  const mode = process.env.MEDIA_FAILOVER || 'auto';
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return workerHealth.isDown();
}

/** Checks the media Worker now (the health check otherwise runs in the background). */
export function checkMediaWorker(): Promise<boolean> {
  return workerHealth.check();
}

/** Public URL of a tiered file, or null when the media base URL isn't configured. */
export function tieredUrl(fileName: string): string | null {
  const base = mediaBaseUrl();
  if (!base) return null;
  const fallback = mediaFallbackBaseUrl();
  return `${fallback && mediaWorkerDown() ? fallback : base}/${fileName}`;
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/**
 * A video of the imported YouTube library as it lies on the HostBrr public site:
 * `<creator uuid>/videos/<video uuid>/<stem>.<ext>`. Same pattern as the media Worker's
 * LIBRARY_PATH_RE: only these are served through the Worker from the library box.
 */
const LIBRARY_VIDEO_RE = new RegExp(`^${UUID}/videos/(${UUID})/([A-Za-z0-9-]+)\\.(?:mp4|m4v|mov|webm|mkv)$`, 'i');

export function isLibraryVideoPath(fileName: string): boolean {
  return LIBRARY_VIDEO_RE.test(fileName);
}

/**
 * The media Worker's id for a library video: `yt-<video uuid>` (`yt-<video uuid>-<stem>` for a
 * stem other than `source`). Derived from the path alone, so every app server and every viewer
 * names the same video the same way and it can only ever be registered under one id.
 */
export function libraryMediaId(fileName: string): string {
  const match = LIBRARY_VIDEO_RE.exec(fileName);
  if (!match) throw new Error(`Not a library video path: "${fileName}"`);
  const [, video, stem] = match;
  return `yt-${video.toLowerCase()}${stem.toLowerCase() === 'source' ? '' : `-${stem.toLowerCase()}`}`;
}

/**
 * Library videos through the media Worker (registered on their first watch, copied to R2 on the
 * 3-viewer rule). MEDIA_LIBRARY_TIERING on the server, NEXT_PUBLIC_MEDIA_LIBRARY_TIERING in the
 * browser (same value); off, library videos stream straight from HostBrr (`@/lib/storage/videoFiles`) as before.
 */
function isLibraryTieringEnabled(): boolean {
  const flag = process.env.MEDIA_LIBRARY_TIERING || process.env.NEXT_PUBLIC_MEDIA_LIBRARY_TIERING;
  return flag === 'true' && mediaBaseUrl() !== null;
}

/**
 * URL of a library video through the media Worker, `<MEDIA_BASE_URL>/<path>` (the same shape as
 * the public-site URL, only the base differs), or null when library tiering is off or the Worker
 * is down: the caller then uses the HostBrr URL.
 */
export function libraryTieredUrl(fileName: string): string | null {
  const base = mediaBaseUrl();
  if (!base || !isLibraryTieringEnabled() || !isLibraryVideoPath(fileName) || mediaWorkerDown()) return null;
  return `${base}/${fileName}`;
}

/** The library path of a URL on the media Worker (`<MEDIA_BASE_URL>/<library path>`), else null. */
function libraryPathOfWorkerUrl(src: string): string | null {
  const base = mediaBaseUrl();
  if (!base || !src.startsWith(`${base}/`)) return null;
  const path = src.slice(base.length + 1).split(/[?#]/)[0];
  return isLibraryVideoPath(path) ? path : null;
}

/**
 * Stored path of a tiered URL on either zone (`https://media.x/media/a_720p.mp4` -> `media/a_720p.mp4`),
 * or of a library video played through the media Worker (`https://media.x/<c>/videos/<v>/source.mp4`),
 * else null.
 */
export function tieredPathFromUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  const library = libraryPathOfWorkerUrl(src);
  if (library) return library;
  for (const base of [mediaBaseUrl(), mediaFallbackBaseUrl()]) {
    if (base && src.startsWith(`${base}/${TIERED_PREFIX}`)) {
      const path = src.slice(base.length + 1).split(/[?#]/)[0];
      return isTieredPath(path) ? path : null;
    }
  }
  return null;
}

/**
 * The same file elsewhere, for a media-domain URL that failed to load: a tiered file on the
 * fallback zone, a library video on the video files hostname (DNS-only, same folder as the public
 * site; the public site itself when none is set; its own failover is Bunny zone two,
 * `@/lib/storage/libraryFallback`); else null.
 */
export function fallbackMediaUrl(src: string | null | undefined): string | null {
  const library = src ? libraryPathOfWorkerUrl(src) : null;
  const publicSite =
    videoFilesBaseUrl() || trimBase(process.env.BUNNY_CDN_BASE || process.env.NEXT_PUBLIC_BUNNY_CDN_BASE);
  if (library) return publicSite ? `${publicSite}/${library}` : null;
  const base = mediaBaseUrl();
  const fallback = mediaFallbackBaseUrl();
  if (!src || !base || !fallback || !src.startsWith(`${base}/${TIERED_PREFIX}`)) return null;
  const path = src.slice(base.length + 1).split(/[?#]/)[0];
  return isTieredPath(path) ? `${fallback}/${path}` : null;
}

/** The media Worker's id for a stored path: `media/1700-abc_720p.mp4` -> `1700-abc_720p`. */
export function mediaIdForPath(fileName: string): string {
  const id = fileName
    .replace(/^media\//, '')
    .replace(/\.[^./]+$/, '')
    .replace(/[^A-Za-z0-9_-]/g, '-');
  if (!id || id.length > 128) throw new Error(`Cannot derive a media id from "${fileName}"`);
  return id;
}

/**
 * Folder and base name of a 720p rendition path, for code that derives its siblings
 * (`videos/<base>_720p.mp4` on Bunny, `media/<base>_720p.mp4` when tiered).
 */
export function parseRenditionPath(fileName: string): { folder: string; base: string } | null {
  const match = /^(videos|media)\/(.+)_720p\.mp4$/.exec(fileName);
  return match ? { folder: match[1], base: match[2] } : null;
}
