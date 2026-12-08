import 'server-only';

import { bunnyUploadBuffer } from '@/lib/bunny';
import { v4 as uuid } from 'uuid';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_BYTES = 10 * 1024 * 1024;
const KYC_FOLDER = 'advertiser-kyc';
const ALLOWED_EXT = /\.(jpe?g|png|webp|pdf)$/i;

export type KycDocumentKind =
  | 'business_registration'
  | 'id_front'
  | 'id_back'
  | 'tax_registration';

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Only accept KYC document URLs produced by `uploadKycDocument`
 * (`${BUNNY_CDN_BASE}/advertiser-kyc/...`). Rejects external / phishing links.
 */
export function isAllowedKycDocumentUrl(raw: string | null | undefined): boolean {
  if (raw == null || raw === '') return true;

  const cdnBase = (process.env.BUNNY_CDN_BASE || '').replace(/\/+$/, '');
  if (!cdnBase) return false;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
  if (parsed.username || parsed.password) return false;
  if (parsed.search || parsed.hash) return false;

  const expectedPrefix = `${cdnBase}/${KYC_FOLDER}/`;
  const withoutQuery = `${parsed.origin}${parsed.pathname}`;
  if (!withoutQuery.startsWith(expectedPrefix)) return false;

  const relative = withoutQuery.slice(cdnBase.length + 1);
  if (!relative.startsWith(`${KYC_FOLDER}/`)) return false;
  if (relative.includes('..') || relative.includes('//')) return false;
  if (!ALLOWED_EXT.test(parsed.pathname)) return false;

  return true;
}

export function assertAllowedKycDocumentUrls(
  docs: Record<string, string | null | undefined>,
): string | null {
  for (const [field, value] of Object.entries(docs)) {
    if (!isAllowedKycDocumentUrl(value)) {
      return `Invalid ${field}: upload the file in Ads Manager. External links are not allowed.`;
    }
  }
  return null;
}

export async function uploadKycDocument(
  file: Blob,
  kind: KycDocumentKind,
): Promise<{ url: string } | { error: string; status: number }> {
  if (!ALLOWED_TYPES.has(file.type)) {
    return { error: 'Unsupported file type. Use JPG, PNG, WEBP, or PDF.', status: 400 };
  }

  if (file.size > MAX_BYTES) {
    return { error: 'File too large. Maximum size is 10MB.', status: 400 };
  }

  const ext = EXT_BY_TYPE[file.type];
  const buffer = Buffer.from(await file.arrayBuffer());
  const remotePath = `${KYC_FOLDER}/${kind}-${Date.now()}-${uuid()}.${ext}`;

  try {
    const url = await bunnyUploadBuffer(buffer, remotePath);
    return { url };
  } catch (error) {
    console.error(`[uploadKycDocument:${kind}]`, error);
    return { error: 'Document upload failed. Please try again.', status: 502 };
  }
}
