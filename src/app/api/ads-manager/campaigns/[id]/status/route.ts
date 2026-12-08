/**
 * PATCH /api/ads-manager/campaigns/:id/status
 * Owner-only activate (ACTIVE) / deactivate (PAUSED) toggle.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';
import { GetAdCampaign } from '@/types/definitions';
import { verifyAccessToCampaign } from '../../verifyAccessToCampaign';

const bodySchema = z.object({
  status: z.enum(['ACTIVE', 'PAUSED']),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { id } = await params;
  const campaignId = parseInt(id, 10);
  if (!Number.isFinite(campaignId)) {
    return NextResponse.json({ error: 'Invalid campaign.' }, { status: 400 });
  }

  if (!(await verifyAccessToCampaign(campaignId, { roles: ['OWNER', 'EDITOR'] }))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const body = bodySchema.parse(await request.json());
    const existing = await prisma.adCampaign.findUnique({
      where: { id: campaignId },
      select: { status: true },
    });
    if (!existing) {
      return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
    }

    if (body.status === 'ACTIVE' && existing.status !== 'ACTIVE' && existing.status !== 'PAUSED') {
      return NextResponse.json(
        { error: 'Only paused campaigns can be activated from the list.' },
        { status: 400 },
      );
    }
    if (body.status === 'PAUSED' && existing.status !== 'ACTIVE' && existing.status !== 'PAUSED') {
      return NextResponse.json(
        { error: 'Only active campaigns can be deactivated from the list.' },
        { status: 400 },
      );
    }

    await prisma.adCampaign.update({
      where: { id: campaignId },
      data: { status: body.status, updatedAt: new Date() },
    });

    // Keep nested delivery aligned when pausing/resuming an already-live package.
    if (body.status === 'PAUSED') {
      await prisma.adSet.updateMany({
        where: { campaignId, status: 'ACTIVE' },
        data: { status: 'PAUSED' },
      });
      const adSets = await prisma.adSet.findMany({ where: { campaignId }, select: { id: true } });
      if (adSets.length) {
        await prisma.ad.updateMany({
          where: { adSetId: { in: adSets.map((s) => s.id) }, status: 'ACTIVE' },
          data: { status: 'PAUSED' },
        });
      }
    } else {
      await prisma.adSet.updateMany({
        where: { campaignId, status: 'PAUSED' },
        data: { status: 'ACTIVE' },
      });
      const adSets = await prisma.adSet.findMany({ where: { campaignId }, select: { id: true } });
      if (adSets.length) {
        await prisma.ad.updateMany({
          where: { adSetId: { in: adSets.map((s) => s.id) }, status: 'PAUSED' },
          data: { status: 'ACTIVE' },
        });
      }
    }

    const full = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: selectAdCampaign,
    });
    return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, user.id));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid status.' }, { status: 422 });
    }
    console.error('[PATCH campaign status]', error);
    return NextResponse.json({ error: 'Failed to update campaign status.' }, { status: 500 });
  }
}
