import { isTieredPath, renditionFamily } from '@/lib/media/tiering';
import { VIDEO_RENDITIONS } from '@/lib/videoQuality';

/*
 * Which stored post-media paths stand for the same file, and which a deleted post may delete
 * (see postFileGuards). Pure path rules, kept apart from the database checks.
 */

const LABELS = VIDEO_RENDITIONS.map((r) => r.label).join('|');
/** A transcoded video on Bunny: videos/<base>_<label>.mp4. */
const BUNNY_RENDITION_RE = new RegExp(`^videos/([A-Za-z0-9_-][A-Za-z0-9._-]{0,200})_(?:${LABELS})\\.mp4$`);
/** A post upload: a bare file name (stored by savePostFiles) or the same file under posts/. */
const POST_UPLOAD_RE = /^(?:posts\/)?([A-Za-z0-9_-][A-Za-z0-9._-]{0,200}\.[A-Za-z0-9]{1,8})$/;

/**
 * Every stored path that stands for the same file or belongs with it: the whole rendition family
 * of a video (only some renditions are referenced in the database), or both ways a post upload
 * is stored (`<name>` and `posts/<name>`).
 */
export function relatedStoredPaths(fileName: string): string[] {
  if (fileName.startsWith('media/')) return isTieredPath(fileName) ? renditionFamily(fileName) : [fileName];
  const rendition = BUNNY_RENDITION_RE.exec(fileName);
  if (rendition) return VIDEO_RENDITIONS.map((r) => `videos/${rendition[1]}_${r.label}.mp4`);
  const upload = POST_UPLOAD_RE.exec(fileName);
  if (upload) return [upload[1], `posts/${upload[1]}`];
  return [fileName];
}

/**
 * The Bunny files a post's media may delete: a post upload under posts/, or a video's rendition
 * family under videos/. Anything else (a folder, which Bunny deletes recursively, or another
 * feature's files such as avatars or thumbnails) is never deleted through a post.
 */
export function deletableBunnyPaths(fileName: string): string[] | null {
  if (BUNNY_RENDITION_RE.test(fileName)) return relatedStoredPaths(fileName);
  const upload = POST_UPLOAD_RE.exec(fileName);
  return upload ? [`posts/${upload[1]}`] : null;
}
