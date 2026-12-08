import 'server-only';
import { bunnyDelete } from '@/lib/bunny';
import { deleteTieredMediaIfUnused } from '@/lib/media/tieredUsage';
import { filesInUse } from './postFileGuards';
import { deletableBunnyPaths, relatedStoredPaths } from './postFilePaths';

/**
 * Deletes a file of a deleted or edited post (`fileName` as savePostFiles stored it, which may
 * come from the client) once nothing else uses it. `ignorePostId`: a post whose media is being
 * replaced, so its own rows don't count as uses.
 */
export async function deleteObject(fileName: string, options: { ignorePostId?: number } = {}) {
  // Tiered videos live on HostBrr (plus an R2 copy while popular), not on Bunny.
  if (fileName.startsWith('media/')) {
    await deleteTieredMediaIfUnused(fileName, options);
    return;
  }

  // On Bunny only a post upload or a video's renditions, never a folder or another feature's file.
  const remotePaths = deletableBunnyPaths(fileName);
  if (!remotePaths) {
    console.warn(`[deleteObject] not deleting "${fileName}": not a post upload or video rendition`);
    return;
  }
  if (await filesInUse(relatedStoredPaths(fileName), options.ignorePostId)) return;
  await Promise.all(remotePaths.map((remotePath) => bunnyDelete(remotePath)));
}
