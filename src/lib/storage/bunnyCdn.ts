/**
 * Stored paths -> URLs on BUNNY_CDN_BASE, the HostBrr public site (formerly Bunny zone one):
 * uploads (videos/, posts/, thumbnails/, …) and the imported YouTube library
 * ({creatorUuid}/videos/{videoUuid}/source.mp4) alike.
 *
 * Video files use VIDEO_FILES_BASE_URL instead when it is set (`./videoFiles`): the same folder on a
 * DNS-only hostname, because Cloudflare's terms restrict video going through its CDN.
 *
 * Bunny pull zone two (BUNNY_LIBRARY_CDN_BASE) is not used here: it is only the failover for
 * library paths while Cloudflare is down (see `./libraryFallback`).
 */
import { isVideoFile, videoFilesBaseUrl } from './videoFiles';

const UUID_RE = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
/** Zone-two dump layout from yt_ingestion assets.storage_path */
const LIBRARY_PATH_RE = new RegExp(`^${UUID_RE}/videos/${UUID_RE}/`, 'i');

const ZONE_ONE_PREFIXES = [
  'videos/',
  'posts/',
  'thumbnails/',
  'marketplace/',
  'ads/',
  'messages/',
  'channels/',
  'channel-requests/',
  'business-pages/',
  'advertiser-kyc/',
];

export function isBunnyLibraryPath(fileName: string): boolean {
  const path = fileName.replace(/^\/+/, '');
  if (LIBRARY_PATH_RE.test(path)) return true;
  // Avoid treating zone-one folders as library
  if (ZONE_ONE_PREFIXES.some((p) => path.startsWith(p))) return false;
  return false;
}

function stripTrailingSlash(url: string) {
  return url.replace(/\/$/, '');
}

/** CDN base for stored paths: BUNNY_CDN_BASE on the server, NEXT_PUBLIC_BUNNY_CDN_BASE in the browser (same value). */
export function resolveBunnyCdnBase(): string {
  return stripTrailingSlash(
    process.env.BUNNY_CDN_BASE || process.env.NEXT_PUBLIC_BUNNY_CDN_BASE || 'https://amanah-cdn.b-cdn.net',
  );
}

/** The host a stored path is fetched from: the video files base for videos (when set), else the public site. */
export function publicFileBase(path: string): string {
  return (isVideoFile(path) && videoFilesBaseUrl()) || resolveBunnyCdnBase();
}

export function buildBunnyUrl(fileName: string): string {
  const path = fileName.replace(/^\/+/, '');
  const base = publicFileBase(path);
  if (path.includes('/')) {
    return `${base}/${path}`;
  }
  // Bare filenames are zone-one post media
  return `${base}/posts/${path}`;
}
