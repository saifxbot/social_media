/**
 * PATCH /api/marketplace/:id
 * - JSON body `{ status: 'ACTIVE' }` puts a paused listing back on sale.
 * - FormData body edits the listing's fields (title, price, photos, etc).
 * Owner-only in both cases.
 *
 * Marking a listing SOLD deliberately does NOT go through here — it needs a buyer so a
 * MarketplaceDeal can be recorded, which is what unlocks the two parties reviewing each
 * other. Use `POST /api/marketplace/:id/sold` for that, and `/renew` to relist.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { serverWriteMarketplaceListing } from '@/hooks/serverWriteMarketplaceListing';
import { verifyAccessToListing } from './verifyAccessToListing';
import { GetMarketplaceListing } from '@/types/definitions';

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const listingId = parseInt(params.id, 10);
  const contentType = request.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    const [user] = await getServerUser();
    if (!user) return NextResponse.json({}, { status: 401 });
    const blocked = await rejectIfSanctioned(user.id);
    if (blocked) return blocked;

    if (!(await verifyAccessToListing(listingId))) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { status } = await request.json();

    if (status === 'SOLD') {
      return NextResponse.json(
        { error: 'Use POST /api/marketplace/:id/sold so the buyer and sale price are recorded.' },
        { status: 400 },
      );
    }
    if (status !== 'ACTIVE') {
      return NextResponse.json({ error: 'Invalid status.' }, { status: 400 });
    }

    const res = await prisma.marketplaceListing.update({
      where: { id: listingId },
      data: { status, soldAt: null },
      select: selectMarketplaceListing(user.id),
    });

    return NextResponse.json<GetMarketplaceListing>(await toGetMarketplaceListing(res));
  }

  const formData = await request.formData();
  return serverWriteMarketplaceListing({ formData, type: 'edit', listingId });
}
