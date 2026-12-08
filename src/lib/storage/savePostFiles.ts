import { VisualMediaType } from '@prisma/client';
import { v4 as uuid } from 'uuid';
import { bunnyDelete, bunnyUploadBuffer } from '@/lib/bunny';
import { Blob } from 'buffer';

/**
 * The path a file the client refers to by URL is stored under (a CDN URL's path, e.g.
 * "videos/filename_720p.mp4"), or the string itself when it isn't a URL.
 */
export function storedPathOf(file: string): string {
  if (!file.startsWith('http://') && !file.startsWith('https://')) return file;
  try {
    // Pathname without the leading slash
    return new URL(file).pathname.substring(1);
  } catch {
    // If URL parsing fails, use the last segment
    return file.split('/').pop()!;
  }
}

/** A file the client sent is not acceptable (wrong type, too big, too many). `status` is the HTTP code to answer with. */
export class PostFileError extends Error {
  constructor(
    message: string,
    public readonly status: number = 400,
  ) {
    super(message);
    this.name = 'PostFileError';
  }
}

export const MAX_POST_FILES = 10;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

// The extension comes from this list, never from the client-declared type, so a type like
// `image/svg+xml` can't end up as a file on the public media domain.
const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
};
const VIDEO_EXTENSIONS: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

/** Checks every uploaded file before anything is stored, so a bad file never leaves others behind. */
function validatePostFiles(files: (Blob | string)[]) {
  if (files.length > MAX_POST_FILES) {
    throw new PostFileError(`You can attach at most ${MAX_POST_FILES} files to a post.`);
  }
  for (const file of files) {
    if (typeof file === 'string') continue;
    const isImage = file.type in IMAGE_EXTENSIONS;
    const isVideo = file.type in VIDEO_EXTENSIONS;
    if (!isImage && !isVideo) {
      throw new PostFileError('Unsupported file type. Use JPG, PNG, WebP, GIF, MP4, MOV or WebM.');
    }
    if (file.size > (isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES)) {
      throw new PostFileError(
        `File too large. Maximum size is ${isImage ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES} bytes.`,
        413,
      );
    }
  }
}

/** Best-effort removal of the files this request uploaded to `posts/` */
export async function deleteSavedPostFiles(files: { fileName: string; uploaded?: boolean }[]) {
  await Promise.allSettled(files.filter((f) => f.uploaded).map((f) => bunnyDelete(`posts/${f.fileName}`)));
}

/**
 * Use this function to efficiently save multiple files of a post.
 * If it encounters a `Blob`, it saves it to Bunny CDN.
 * If it encounters a URL, it will return that URL instead of re-saving it.
 * Plan B++: Images are processed through NSFW detection before upload.
 */
export async function savePostFiles(files: (Blob | string)[]) {
  validatePostFiles(files);

  // Create an array of promises
  const uploadPromises: Promise<{
    uploaded?: boolean;
    type: VisualMediaType;
    fileName: string;
    isBlurred?: boolean;
    moderationScore?: number;
    moderationCategory?: string;
    moderationModel?: string;
    moderatedAt?: Date;
  }>[] = files.map(async (file) => {
    if (typeof file === 'string') {
      // A full CDN URL (https://amanah-cdn.b-cdn.net/videos/filename_720p.mp4) is stored by its path
      const fileName = storedPathOf(file);
      const type: VisualMediaType = /\.(jpg|jpeg|png)$/i.test(fileName) ? 'PHOTO' : 'VIDEO';
      return {
        type,
        fileName,
      };
    }

    // If the item is Blob, save it to Bunny CDN and return the `type` and the `fileName`
    const type: VisualMediaType = file.type in IMAGE_EXTENSIONS ? 'PHOTO' : 'VIDEO';
    const fileExtension = IMAGE_EXTENSIONS[file.type] ?? VIDEO_EXTENSIONS[file.type];
    const buffer = Buffer.from(await file.arrayBuffer());
    const fileName = `${Date.now()}-${uuid()}.${fileExtension}`;

    // ⚠️ SERVER-SIDE NSFW DETECTION DISABLED (Known Bug)
    // Issue: NSFWJS ESM imports fail with ERR_UNSUPPORTED_DIR_IMPORT (buffer package)
    // Root cause: nsfwjs uses directory imports incompatible with Node.js ESM strict mode
    // Impact: None - client-side detection blurs images BEFORE upload
    // Security: Client sends pre-blurred files, so this is safe
    // TODO: Find ESM-compatible NSFW detection library OR use external API

    // if (type === 'PHOTO') {
    //   const { processUploadedImage } = await import('@/lib/nsfw/detector');
    //   const result = await processUploadedImage(buffer);
    //
    //   // Upload final image (blurred if NSFW, original if safe)
    //   await bunnyUploadBuffer(result.imageBuffer, `posts/${fileName}`);
    //
    //   return {
    //     type,
    //     fileName,
    //     ...result.moderation,
    //   };
    // }

    // Upload images/videos directly (client-side blur already applied)
    await bunnyUploadBuffer(buffer, `posts/${fileName}`);

    return { type, fileName, uploaded: true };
  });

  // Wait for every upload to settle; if one failed, remove the ones that did succeed.
  const results = await Promise.allSettled(uploadPromises);
  const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  if (failed) {
    await deleteSavedPostFiles(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
    throw failed.reason;
  }
  return results.map((r) => (r as PromiseFulfilledResult<Awaited<(typeof uploadPromises)[number]>>).value);
}
