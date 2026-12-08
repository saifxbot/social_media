import sharp from 'sharp';
import { randomUUID } from 'crypto';
import { bunnyUploadBuffer } from '@/lib/bunny';
import { isBunnyConfigured, saveBufferLocally } from './localFileStore';

export class InvalidPlaylistThumbnail extends Error {}

export async function savePlaylistThumbnail(file: FormDataEntryValue | null) {
  if (file === null) return undefined;
  if (typeof file === 'string' || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new InvalidPlaylistThumbnail('Thumbnail must be a JPEG, PNG or WebP image');
  }
  if (!file.size || file.size > 6 * 1024 * 1024) {
    throw new InvalidPlaylistThumbnail('Thumbnail must be smaller than 6 MB');
  }
  let buffer: Buffer;
  try {
    buffer = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 40_000_000 })
      .rotate().resize(1280, 720, { fit: 'inside', withoutEnlargement: true }).webp().toBuffer();
  } catch {
    throw new InvalidPlaylistThumbnail('Invalid thumbnail image');
  }
  const path = `playlists/${randomUUID()}.webp`;
  if (!isBunnyConfigured()) return saveBufferLocally(buffer, path);
  await bunnyUploadBuffer(buffer, path);
  return path;
}
