import 'server-only';
import { bunnyDelete } from '@/lib/bunny';

export async function deleteObject(fileName: string) {
  // Delete from Bunny CDN. Files attached via a channel-video CDN URL (e.g. "videos/x.mp4",
  // "thumbnails/x.jpg") already carry their real remote path; only bare post-upload
  // filenames need the "posts/" prefix.
  const remotePath = fileName.includes('/') ? fileName : `posts/${fileName}`;
  await bunnyDelete(remotePath);
}
