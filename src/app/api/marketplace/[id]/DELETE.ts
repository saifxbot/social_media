/**
 * DELETE /api/marketplace/:id
 * - Allows the owning seller to soft-delete a listing (status -> DELETED).
 * - The associated images are left on the CDN in case of accidental deletion,
 *   consistent with how listing edits handle no-longer-referenced images.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { verifyAccessToListing } from './verifyAccessToListing';

export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const listingId = parseInt(params.id, 10);

  if (!(await verifyAccessToListing(listingId))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const res = await prisma.marketplaceListing.update({
    where: { id: listingId },
    data: { status: 'DELETED' },
    select: { id: true },
  });

  return NextResponse.json({ id: res.id });
}
