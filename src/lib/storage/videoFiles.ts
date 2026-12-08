/*
 * Where video files are fetched from. Images keep using the HostBrr public site
 * (BUNNY_CDN_BASE), which Cloudflare proxies and caches. Cloudflare's terms restrict video that
 * is stored outside Cloudflare going through its CDN, so videos use a second hostname for the
 * same HostBrr folder that is DNS only (no Cloudflare in front), e.g. https://files.islamicapps.ai.
 * Unset, videos stay on the public site as before.
 *
 * No server-only imports: client components resolve URLs through fileNameToUrl too. (`publicFileBase`, which picks between the two bases, is in `./bunnyCdn`.)
 */
const VIDEO_EXTENSION_RE = /\.(?:mp4|m4v|mov|webm|mkv|3gp)$/i;

/** Whether a stored path or URL names a video file (by extension, ignoring any `?query` or `#hash`). */
export function isVideoFile(pathOrUrl: string): boolean {
  return VIDEO_EXTENSION_RE.test(pathOrUrl.split(/[?#]/)[0]);
}

/** VIDEO_FILES_BASE_URL on the server, NEXT_PUBLIC_VIDEO_FILES_BASE_URL in the browser (same value), or null. */
export function videoFilesBaseUrl(): string | null {
  const value = process.env.VIDEO_FILES_BASE_URL?.trim() || process.env.NEXT_PUBLIC_VIDEO_FILES_BASE_URL?.trim();
  return value ? value.replace(/\/+$/, '') : null;
}
