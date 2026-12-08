import { isTieredPath, libraryTieredUrl, tieredUrl } from '@/lib/media/tiering';
import { buildBunnyUrl, resolveBunnyCdnBase } from './bunnyCdn';
import { libraryPathOf, withLibraryFallback } from './libraryFallback';
import { isVideoFile, videoFilesBaseUrl } from './videoFiles';

/**
 * A video URL stored on the public site moves to the video files hostname (same path), because
 * Cloudflare proxies the public site and its terms restrict video going through its CDN. Images
 * and everything else stay as they are, and so does a video when no video base is set.
 */
function withVideoFilesBase(url: string): string {
  const videoBase = videoFilesBaseUrl();
  const publicBase = resolveBunnyCdnBase();
  if (!videoBase || !url.startsWith(`${publicBase}/`) || !isVideoFile(url)) return url;
  return `${videoBase}/${url.slice(publicBase.length + 1)}`;
}

/**
 * The database only stores the `fileName` of the files (image/video),
 * use this function to get the full Bunny CDN URL of the file.
 *
 * Uploads (videos/, posts/, …) and the imported YouTube library ({uuid}/videos/{uuid}/…)
 * → BUNNY_CDN_BASE, the HostBrr public site. With library tiering on, library videos go through
 * the media Worker instead (same path, the Worker's base), which counts their viewers and serves
 * popular ones from R2 (`@/lib/media/tiering`). While Cloudflare (in front of that site) is
 * unreachable, library URLs use Bunny pull zone two, BUNNY_LIBRARY_CDN_BASE (`./libraryFallback`).
 * Video files are fetched from VIDEO_FILES_BASE_URL (a DNS-only hostname for the same folder)
 * rather than the Cloudflare-proxied public site, images stay on the public site (`./videoFiles`).
 *
 * @param fileName The filename of the image or video.
 * @returns The full URL of the image or video.
 */
export function fileNameToUrl(fileName: string | null) {
  if (!fileName) return null;

  // A full URL is returned as-is, except that a video on the HostBrr public site moves to the
  // video files hostname, and a library URL moves to the Bunny failover zone while that site is
  // unreachable (see `./libraryFallback`).
  if (fileName.startsWith('http://') || fileName.startsWith('https://')) {
    const library = libraryPathOf(fileName);
    return (library && libraryTieredUrl(library)) || withLibraryFallback(withVideoFilesBase(fileName));
  }

  // Already a root-relative path — it is a /public asset, not a stored fileName.
  if (fileName.startsWith('/')) {
    return fileName;
  }

  // `uploads/` is written by the local fallback in `./localFileStore`; `images/` are
  // assets that ship in the repo (seed avatars, placeholders). Both live under /public
  // and are served by Next itself, so they must not be prefixed with the CDN host.
  if (fileName.startsWith('uploads/') || fileName.startsWith('images/')) {
    return `/${fileName}`;
  }

  // Tiered videos (`media/...`) are served through the media Worker, which redirects to
  // HostBrr, R2 or the Bunny failover (see `@/lib/media/tiering`).
  if (isTieredPath(fileName)) {
    const url = tieredUrl(fileName);
    if (url) return url;
  }

  // Library videos through the media Worker while library tiering is on and the Worker is up.
  const libraryUrl = libraryTieredUrl(fileName);
  if (libraryUrl) return libraryUrl;

  return withLibraryFallback(buildBunnyUrl(fileName));
}
