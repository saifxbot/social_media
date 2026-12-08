/**
 * Bunny failover for the imported YouTube library (`<uuid>/videos/<uuid>/source.mp4`).
 *
 * Normally those files are served by the HostBrr public site (BUNNY_CDN_BASE), which is reached
 * through Cloudflare. If Cloudflare is unreachable, the same paths are served by Bunny pull zone
 * two (BUNNY_LIBRARY_CDN_BASE), whose origin is HostBrr. Bunny takes no library traffic otherwise.
 * Like the tiered failover in `@/lib/media/tiering`: the server builds library URLs on zone two
 * while its health check says the public site is down, the browser retries a library video that
 * fails to load there (`mediaWatcher.ts`), and MEDIA_FAILOVER (`auto` | `on` | `off`) applies.
 *
 * Only library paths fail over; other public files have no Bunny copy. Stored paths never change:
 * only the base of the URL built from them does.
 *
 * No server-only imports: client components resolve URLs through fileNameToUrl too.
 */
import { createMediaHealth } from '@/lib/media/mediaHealth';
import { isBunnyLibraryPath } from './bunnyCdn';
import { videoFilesBaseUrl } from './videoFiles';

function trimBase(url: string | undefined): string | null {
  return url ? url.replace(/\/+$/, '') : null;
}

/** The HostBrr public site, as fileNameToUrl uses it. */
export function publicBaseUrl(): string | null {
  return trimBase(process.env.BUNNY_CDN_BASE || process.env.NEXT_PUBLIC_BUNNY_CDN_BASE);
}

/** Bunny pull zone two, the library's failover, or null when there is none. */
export function libraryFallbackBaseUrl(): string | null {
  return trimBase(process.env.BUNNY_LIBRARY_CDN_BASE || process.env.NEXT_PUBLIC_BUNNY_LIBRARY_CDN_BASE);
}

const publicSiteHealth = createMediaHealth({
  label: 'HostBrr public site',
  url: () => {
    const base = publicBaseUrl();
    return base ? `${base}/` : null;
  },
  // Any answer from the site means Cloudflare is serving it (a missing page is still an answer);
  // Cloudflare's own failures are 5xx (520-530) or no answer at all.
  healthy: (res) => res.status < 500,
});

/** Whether new library URLs should point at the failover zone (server only). */
export function publicSiteDown(): boolean {
  if (typeof window !== 'undefined' || !libraryFallbackBaseUrl()) return false;
  const mode = process.env.MEDIA_FAILOVER || 'auto';
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return publicSiteHealth.isDown();
}

/** Checks the public site now (the health check otherwise runs in the background). */
export function checkPublicSite(): Promise<boolean> {
  return publicSiteHealth.check();
}

/**
 * The library path of a URL on the public site or on the video files hostname (the same folder,
 * `<uuid>/videos/<uuid>/…`), else null.
 */
export function libraryPathOf(url: string): string | null {
  for (const base of [publicBaseUrl(), videoFilesBaseUrl()]) {
    if (!base || !url.startsWith(`${base}/`)) continue;
    const path = url.slice(base.length + 1);
    return isBunnyLibraryPath(path.split(/[?#]/)[0]) ? path : null;
  }
  return null;
}

/** A library URL moved to the failover zone while the public site is down; otherwise unchanged. */
export function withLibraryFallback(url: string): string {
  const path = libraryPathOf(url);
  const fallback = libraryFallbackBaseUrl();
  return path !== null && fallback && publicSiteDown() ? `${fallback}/${path}` : url;
}

/** The same library file on the failover zone, for a URL that failed to load; else null. */
export function fallbackLibraryUrl(src: string | null | undefined): string | null {
  if (!src) return null;
  const path = libraryPathOf(src);
  const fallback = libraryFallbackBaseUrl();
  return path !== null && fallback ? `${fallback}/${path}` : null;
}
