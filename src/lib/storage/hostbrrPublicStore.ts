import path from 'path';
import { withHostbrrSftp } from '@/lib/media/hostbrrStorage';

/*
 * Public files (images, thumbnails, avatars, documents, untiered videos) on the HostBrr box,
 * replacing Bunny storage zone one. They go over SFTP into HOSTBRR_PUBLIC_DIR, the web folder
 * of a static site on the box (e.g. domains/media.islamicapps.ai/public_html), under the same
 * relative paths they had on Bunny (posts/..., thumbnails/..., channels/...). They are served
 * by that site, so BUNNY_CDN_BASE / NEXT_PUBLIC_BUNNY_CDN_BASE point at it
 * (e.g. https://media.islamicapps.ai) and stored URLs and fileNameToUrl keep working unchanged.
 *
 * Tiered videos (media/...) are NOT written here: they go to the private vault
 * (src/lib/media/hostbrrStorage.ts) and are served through the media Worker.
 */

/** File types the public folder may hold. Anything the web server could execute is refused. */
const ALLOWED_EXTENSIONS = new Set([
  // images
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'heic', 'heif', 'bmp', 'ico', 'svg',
  // video
  'mp4', 'm4v', 'mov', 'webm', 'mkv', '3gp',
  // audio
  'mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'weba',
  // documents and opaque uploads
  'pdf', 'bin',
]);

const SEGMENT_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

/** True when public files should go to HostBrr instead of Bunny storage. */
export function isHostbrrPublicStoreEnabled(): boolean {
  return Boolean(
    process.env.HOSTBRR_PUBLIC_DIR &&
      process.env.HOSTBRR_SFTP_HOST &&
      process.env.HOSTBRR_SFTP_USER &&
      process.env.HOSTBRR_SFTP_HOST_FINGERPRINT,
  );
}

function publicDir(): string {
  const dir = (process.env.HOSTBRR_PUBLIC_DIR ?? '').replace(/\/+$/, '');
  if (!dir) throw new Error('HOSTBRR_PUBLIC_DIR must be set');
  return dir;
}

/**
 * A relative path of plain segments ending in an allowed file type: no `..`, no hidden files
 * (`.htaccess`), no absolute paths, no scripts. Throws otherwise, before anything is sent.
 */
export function assertPublicPath(remotePath: string): string {
  const clean = remotePath.replace(/^\/+/, '');
  const segments = clean.split('/');
  const ext = path.posix.extname(clean).slice(1).toLowerCase();
  if (
    clean.length === 0 ||
    clean.length > 500 ||
    !segments.every((s) => SEGMENT_RE.test(s)) ||
    !ALLOWED_EXTENSIONS.has(ext) ||
    clean.startsWith('media/') // the tiering vault's namespace, never the public folder
  ) {
    throw new Error(`Refusing to store "${remotePath}" in the public folder`);
  }
  return clean;
}

/** Writes one file (from a buffer or a local path) as `<name>.part`, then renames it into place. */
export async function hostbrrPublicPut(source: Buffer | string, remotePath: string): Promise<void> {
  const relative = assertPublicPath(remotePath);
  const target = `${publicDir()}/${relative}`;
  const partial = `${target}.part`;
  try {
    await withHostbrrSftp(async (sftp) => {
      try {
        await sftp.mkdir(path.posix.dirname(target), true);
        if (typeof source === 'string') await sftp.fastPut(source, partial);
        else await sftp.put(source, partial);
        if (await sftp.exists(target)) await sftp.delete(target);
        await sftp.rename(partial, target);
      } catch (error) {
        // Don't leave a half-written `.part` behind (it also eats disk space on the box).
        await sftp.delete(partial).catch(() => undefined);
        throw error;
      }
      // Readable by the web server, which may run as another user than the SFTP account.
      await sftp.chmod(target, 0o644).catch(() => undefined);
    });
  } catch (error) {
    // Keep the real cause in the server log; callers get a clean message with no storage paths in it.
    console.error(`[hostbrrPublicPut] upload of "${relative}" failed:`, error);
    throw new Error('Media upload failed');
  }
}

/** Deletes one public file; a file that is already gone is not an error. */
export async function hostbrrPublicDelete(remotePath: string): Promise<void> {
  const relative = assertPublicPath(remotePath);
  const target = `${publicDir()}/${relative}`;
  await withHostbrrSftp(async (sftp) => {
    if (await sftp.exists(target)) await sftp.delete(target);
  });
}
