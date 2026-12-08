import { v4 as uuid } from 'uuid';
import { Blob } from 'buffer';
import { bunnyUploadBuffer } from '@/lib/bunny';
import { isBunnyConfigured, saveBufferLocally } from './localFileStore';

/**
 * Saves one ad creative's image/video, the same way `saveMarketplaceListingFiles`
 * saves listing photos: a `Blob` is uploaded (to Bunny, or to `public/uploads` locally
 * when Bunny has no real credentials); a string is an existing CDN path/URL and is
 * returned unchanged so an edit that didn't touch the media does not re-upload it.
 */
export async function saveAdCreativeFile(file: Blob | string): Promise<{ fileName: string }> {
  if (typeof file === 'string') {
    let fileName = file;

    if (file.startsWith('http://') || file.startsWith('https://')) {
      try {
        fileName = new URL(file).pathname.substring(1);
      } catch {
        fileName = file.split('/').pop()!;
      }
    }

    if (fileName.startsWith('/')) fileName = fileName.substring(1);

    return { fileName };
  }

  const fileExtension = (() => {
    const subtype = (file.type.split('/')[1] || '').toLowerCase();
    if (!subtype) return 'bin';
    if (subtype === 'jpeg') return 'jpg';
    if (subtype === 'quicktime') return 'mov';
    return subtype.replace(/[^a-z0-9]/g, '') || 'bin';
  })();
  const buffer = Buffer.from(await file.arrayBuffer());
  const relativePath = `ads/${Date.now()}-${uuid()}.${fileExtension}`;

  if (!isBunnyConfigured()) {
    return { fileName: await saveBufferLocally(buffer, relativePath) };
  }

  await bunnyUploadBuffer(buffer, relativePath);

  return { fileName: relativePath };
}
