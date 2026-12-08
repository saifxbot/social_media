import 'server-only';

import { bunnyUploadBuffer } from '@/lib/bunny';
import { v4 as uuid } from 'uuid';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'application/pdf']);
const MAX_BYTES = 10 * 1024 * 1024;

export type BusinessPageDocumentKind = 'businessLicense' | 'shareRegister' | 'nationalId';

const KIND_PREFIX: Record<BusinessPageDocumentKind, string> = {
  businessLicense: 'business-license',
  shareRegister: 'share-register',
  nationalId: 'national-id',
};

function extensionFor(file: Blob, originalName?: string): string {
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/jpeg' || file.type === 'image/jpg') return 'jpg';
  const fromName = originalName?.split('.').pop()?.toLowerCase();
  if (fromName === 'pdf' || fromName === 'png' || fromName === 'jpg' || fromName === 'jpeg') {
    return fromName === 'jpeg' ? 'jpg' : fromName;
  }
  return 'bin';
}

export async function uploadBusinessPageDocument(
  file: Blob,
  kind: BusinessPageDocumentKind,
  originalName?: string,
): Promise<{ url: string } | { error: string; status: number }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    return { error: 'Unsupported file type. Use JPG, PNG, or PDF.', status: 400 };
  }

  if (file.size <= 0) {
    return { error: 'Document file is empty.', status: 400 };
  }

  if (file.size > MAX_BYTES) {
    return { error: 'File too large. Maximum size is 10MB.', status: 400 };
  }

  const ext = extensionFor(file, originalName);
  const buffer = Buffer.from(await file.arrayBuffer());
  const remotePath = `business-pages/docs/${KIND_PREFIX[kind]}-${Date.now()}-${uuid()}.${ext}`;

  try {
    const url = await bunnyUploadBuffer(buffer, remotePath);
    return { url };
  } catch (error) {
    console.error(`[uploadBusinessPageDocument:${kind}]`, error);
    return { error: 'Document upload failed. Please try again.', status: 502 };
  }
}

export function isDocumentFile(value: FormDataEntryValue | null): value is File {
  return Boolean(value && typeof value === 'object' && 'arrayBuffer' in value && 'size' in value);
}
