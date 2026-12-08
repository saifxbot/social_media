import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { isTieredPath } from '@/lib/media/tiering';
import { relatedStoredPaths } from './postFilePaths';

/*
 * A post's files may be URLs the client sends (new uploads are referenced by their CDN URL,
 * and an edited post sends back its current media), and savePostFiles stores their path as is.
 * These guards decide which stored paths a user may attach to a post and which files a deleted
 * or edited post may delete, so nobody can take over, or delete, someone else's files.
 */

/** A post can't fan out to more tiered files than this (each costs lookups, and a delete each). */
export const MAX_TIERED_FILES_PER_POST = 10;

/** Whether any video, rendition or post media points at one of these stored paths. */
export async function filesInUse(paths: string[], ignorePostId?: number): Promise<boolean> {
  const [renditions, videos, postMedia] = await Promise.all([
    prisma.videoTranscode.count({ where: { filePath: { in: paths } } }),
    prisma.video.count({ where: { OR: [{ originalFile: { in: paths } }, { videoFileName: { in: paths } }] } }),
    prisma.visualMedia.count({
      where: { fileName: { in: paths }, ...(ignorePostId !== undefined ? { NOT: { postId: ignorePostId } } : {}) },
    }),
  ]);
  return renditions + videos + postMedia > 0;
}

/**
 * Whether a user may attach these files (as savePostFiles stores them) to a post. No file, nor
 * one that belongs with it, may be used by someone else's video, rendition or post: a fresh
 * upload isn't used by anything yet, and the files of a post being edited are the user's own.
 * Tiered (media/) paths must also be well-formed video files, at most 10 per post.
 */
export async function postFilesUsableBy(userId: string, fileNames: string[]): Promise<boolean> {
  const tiered = [...new Set(fileNames.filter((fileName) => fileName.startsWith('media/')))];
  if (tiered.length > MAX_TIERED_FILES_PER_POST || !tiered.every(isTieredPath)) return false;
  const paths = [...new Set(fileNames.flatMap(relatedStoredPaths))];
  if (paths.length === 0) return true;
  const [renditions, videos, postMedia] = await Promise.all([
    prisma.videoTranscode.count({ where: { filePath: { in: paths }, video: { uploaderId: { not: userId } } } }),
    prisma.video.count({
      where: { uploaderId: { not: userId }, OR: [{ originalFile: { in: paths } }, { videoFileName: { in: paths } }] },
    }),
    prisma.visualMedia.count({ where: { fileName: { in: paths }, userId: { not: userId } } }),
  ]);
  return renditions + videos + postMedia === 0;
}
