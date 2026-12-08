import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { createClickToken } from '@/lib/ads/conversions';
import { chargeAdDelivery } from '@/lib/ads/billing';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  impressionId: z.number().int().positive().optional(),
  campaignId: z.number().int().positive(),
  creativeId: z.number().int().positive(),
  adId: z.string().min(1),
  clickToken: z.string().min(8).max(64).optional(),
  clearingPrice: z.number().positive().optional(),
});

/** POST /api/ads/clicks — mark click + server-side spend charge. */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = bodySchema.parse(await request.json());
    const token = body.clickToken || createClickToken();

    if (body.impressionId) {
      await prisma.adImpression.updateMany({
        where: { id: body.impressionId, userId: user.id },
        data: {
          clicked: true,
          clickedAt: new Date(),
          clickToken: token,
        },
      });
    }

    const ad = await prisma.ad.findUnique({
      where: { id: body.adId },
      select: {
        adSetId: true,
        adSet: { select: { campaign: { select: { advertiserId: true } } } },
      },
    });
    if (!ad) return NextResponse.json({ error: 'Ad not found.' }, { status: 404 });

    const clickCost = body.clearingPrice != null ? Math.max(0.01, body.clearingPrice) : 0.05;
    const { charged } = await chargeAdDelivery({
      advertiserUserId: ad.adSet.campaign.advertiserId,
      campaignId: body.campaignId,
      adSetId: ad.adSetId,
      creativeId: body.creativeId,
      impressionId: body.impressionId ?? null,
      amount: clickCost,
      reason: 'CLICK',
    });

    await prisma.$transaction([
      prisma.adCreative.update({
        where: { id: body.creativeId },
        data: { clicks: { increment: 1 } },
      }),
      prisma.adCampaign.update({
        where: { id: body.campaignId },
        data: { clicks: { increment: 1 } },
      }),
    ]);

    return NextResponse.json({ success: true, clickToken: token, cost: charged });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads/clicks]', error);
    return NextResponse.json({ error: 'Failed to record click.' }, { status: 500 });
  }
}
