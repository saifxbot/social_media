import 'server-only';

import { bunnyUploadBuffer } from '@/lib/bunny';
import { v4 as uuid } from 'uuid';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const MAX_BYTES = 5 * 1024 * 1024;

export async function uploadBusinessPageImage(
  file: Blob,
  kind: 'logo' | 'cover',
): Promise<{ url: string } | { error: string; status: number }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    return { error: 'Unsupported file type. Use JPG or PNG.', status: 400 };
  }

  if (file.size > MAX_BYTES) {
    return { error: 'File too large. Maximum size is 5MB.', status: 400 };
  }

  const ext = file.type.split('/')[1] === 'jpeg' ? 'jpg' : file.type.split('/')[1];
  const buffer = Buffer.from(await file.arrayBuffer());
  const prefix = kind === 'logo' ? 'logo' : 'cover';
  const remotePath = `business-pages/${prefix}-${Date.now()}-${uuid()}.${ext}`;

  try {
    const url = await bunnyUploadBuffer(buffer, remotePath);
    return { url };
  } catch (error) {
    console.error(`[uploadBusinessPageImage:${kind}]`, error);
    return { error: 'Media upload failed. Please try again.', status: 502 };
  }
}
