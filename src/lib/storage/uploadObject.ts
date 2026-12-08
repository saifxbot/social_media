import 'server-only';
import { bunnyUploadBuffer } from '@/lib/bunny';

export async function uploadObject(file: Buffer, fileName: string, _type: string) {
  // Upload to Bunny CDN
  await bunnyUploadBuffer(file, `posts/${fileName}`);
}
