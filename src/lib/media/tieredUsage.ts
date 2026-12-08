import 'server-only';
import { filesInUse } from '@/lib/storage/postFileGuards';
import { deleteTieredMedia } from './mediaService';
import { isTieredPath, renditionFamily } from './tiering';

/**
 * Deletes a tiered file's whole rendition family from the media service, R2 and HostBrr once
 * nothing uses any of it (only some renditions are referenced in the database). A user who
 * attaches someone else's file to their own post can't delete it by deleting that post.
 * `ignorePostId` skips a post whose media is being replaced right now.
 */
export async function deleteTieredMediaIfUnused(
  path: string,
  options: { ignorePostId?: number } = {},
): Promise<boolean> {
  if (!isTieredPath(path)) return false;
  const family = renditionFamily(path);
  if (await filesInUse(family, options.ignorePostId)) return false;
  await deleteTieredMedia(family);
  return true;
}
