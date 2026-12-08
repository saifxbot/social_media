import 'server-only';
import fs from 'fs/promises';
import path from 'path';
import { isBunnyConfigured } from './isBunnyConfigured';

export { isBunnyConfigured };

/**
 * Filesystem fallback for uploads when Bunny CDN is not configured.
 *
 * Bunny needs a real storage zone and API key; a checkout with the placeholder values
 * still in `.env` gets a 401 on every upload, which makes anything with an image
 * impossible to exercise locally. Rather than fail, files land in `public/uploads/`
 * and are served by Next as static assets.
 *
 * This is a development convenience — `public/uploads` is gitignored and does not
 * survive a container rebuild, so production still wants real Bunny credentials.
 * As soon as those are set, `isBunnyConfigured()` flips and nothing routes here.
 */

/** Everything written here lives under `public/`, so the URL is the path minus that prefix. */
const PUBLIC_DIR = path.join(process.cwd(), 'public');

let warned = false;

/**
 * Writes a buffer under `public/uploads/...` and returns the stored fileName
 * (e.g. `uploads/marketplace/1712-abc.jpg`), which `fileNameToUrl` turns into `/uploads/...`.
 */
export async function saveBufferLocally(buffer: Buffer, relativePath: string): Promise<string> {
  if (!warned) {
    warned = true;
    console.warn(
      '[storage] Bunny CDN is not configured — saving uploads to public/uploads instead. ' +
        'Set BUNNY_STORAGE_ZONE, BUNNY_API_KEY and BUNNY_CDN_BASE for real storage.',
    );
  }

  const fileName = path.posix.join('uploads', relativePath);
  const target = path.join(PUBLIC_DIR, fileName);

  await fs.mkdir(path.dirname(target), { recursive: true });
  // Wrapped the same way `bunnyUpload` does — this @types/node version does not accept
  // a bare Buffer here.
  await fs.writeFile(target, new Uint8Array(buffer));

  return fileName;
}

/** True for a fileName produced by `saveBufferLocally`. */
export function isLocalFileName(fileName: string): boolean {
  return fileName.startsWith('uploads/');
}

/** Removes a locally stored file. A missing file is not an error — the goal is it being gone. */
export async function deleteLocalFile(fileName: string): Promise<void> {
  if (!isLocalFileName(fileName)) return;

  // Resolve and confirm the path stays inside public/uploads, so a crafted fileName
  // cannot walk out of it and delete something else.
  const target = path.resolve(PUBLIC_DIR, fileName);
  const uploadsRoot = path.resolve(PUBLIC_DIR, 'uploads');
  if (!target.startsWith(uploadsRoot + path.sep)) return;

  await fs.rm(target, { force: true });
}
