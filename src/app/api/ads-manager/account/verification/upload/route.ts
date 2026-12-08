import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import { uploadKycDocument, type KycDocumentKind } from '@/lib/ads/uploadKycDocument';

export const dynamic = 'force-dynamic';

const VALID_KINDS = new Set<KycDocumentKind>(['business_registration', 'id_front', 'id_back', 'tax_registration']);

/** POST /api/ads-manager/account/verification/upload — upload a single KYC document, returns its CDN URL. */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await getAdvertiserAccess(user.id);
  if (!access) return NextResponse.json({ error: 'Account missing' }, { status: 404 });
  if (access.role !== 'OWNER') {
    return NextResponse.json({ error: 'Only the account owner can submit KYC documents.' }, { status: 403 });
  }

  const formData = await request.formData();
  const kind = formData.get('kind');
  if (typeof kind !== 'string' || !VALID_KINDS.has(kind as KycDocumentKind)) {
    return NextResponse.json({ error: 'Invalid document kind.' }, { status: 400 });
  }

  const file = formData.get('file');
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: 'File is required.' }, { status: 400 });
  }

  const result = await uploadKycDocument(file, kind as KycDocumentKind);
  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  return NextResponse.json({ url: result.url });
}
