/**
 * DELETE /api/ads-manager/campaigns/:id
 * Owner-only. Only DRAFT campaigns can be deleted.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { verifyAccessToCampaign } from '../verifyAccessToCampaign';

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } },
) {
  const resolved = await Promise.resolve(params);
  const campaignId = parseInt(resolved.id, 10);

  if (!(await verifyAccessToCampaign(campaignId, { roles: ['OWNER', 'EDITOR'] }))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const campaign = await prisma.adCampaign.findUnique({ where: { id: campaignId }, select: { status: true } });
  if (campaign?.status !== 'DRAFT') {
    return NextResponse.json({ error: 'Only draft campaigns can be deleted.' }, { status: 400 });
  }

  await prisma.adCampaign.delete({ where: { id: campaignId } });

  return NextResponse.json({ id: campaignId });
}
