import { v4 as uuid } from 'uuid';
import { bunnyUploadBuffer } from '@/lib/bunny';
import { Blob } from 'buffer';
import { isBunnyConfigured, saveBufferLocally } from './localFileStore';

/**
 * Use this function to efficiently save multiple images of a marketplace listing.
 * If it encounters a `Blob`, it saves it to Bunny CDN — or to `public/uploads` when
 * Bunny has no real credentials, so local development still works.
 * If it encounters a URL, it will return that URL's path instead of re-saving it.
 */
export async function saveMarketplaceListingFiles(files: (Blob | string)[]) {
  const uploadPromises: Promise<{ fileName: string }>[] = files.map(async (file) => {
    if (typeof file === 'string') {
      let fileName = file;

      if (file.startsWith('http://') || file.startsWith('https://')) {
        try {
          const url = new URL(file);
          fileName = url.pathname.substring(1);
        } catch {
          fileName = file.split('/').pop()!;
        }
      }

      // An edit round-trips existing photos back as the URLs they were rendered with,
      // so a locally-stored `uploads/x.jpg` returns as `/uploads/x.jpg`. Drop the
      // leading slash to get back to the stored fileName — otherwise it looks like a
      // brand new file and the edit deletes the original out from under itself.
      if (fileName.startsWith('/')) fileName = fileName.substring(1);

      return { fileName };
    }

    const fileExtension = file.type.split('/')[1];
    const buffer = Buffer.from(await file.arrayBuffer());
    // Store the `marketplace/` prefix as part of the fileName so `fileNameToUrl`
    // resolves it to the right CDN folder instead of defaulting to `posts/`.
    const relativePath = `marketplace/${Date.now()}-${uuid()}.${fileExtension}`;

    if (!isBunnyConfigured()) {
      // Returns an `uploads/...` fileName, which `fileNameToUrl` serves from /public.
      return { fileName: await saveBufferLocally(buffer, relativePath) };
    }

    await bunnyUploadBuffer(buffer, relativePath);

    return { fileName: relativePath };
  });

  return Promise.all(uploadPromises);
}
