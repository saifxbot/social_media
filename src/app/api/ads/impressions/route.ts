import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { chargeAdDelivery } from '@/lib/ads/billing';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  campaignId: z.number().int().positive(),
  creativeId: z.number().int().positive(),
  adId: z.string().min(1),
  placement: z.string().min(1).default('feed'),
  pageUrl: z.string().optional(),
  clickToken: z.string().min(8).max(64).optional(),
  clearingPrice: z.number().positive().optional(),
});

function clientIp(request: NextRequest) {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  );
}

/** POST /api/ads/impressions — record impression + server-side spend charge. */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = bodySchema.parse(await request.json());
    const ip = clientIp(request);
    const ipHash = createHash('sha256').update(ip).digest('hex');

    const ad = await prisma.ad.findUnique({
      where: { id: body.adId },
      select: {
        id: true,
        adSetId: true,
        creativeId: true,
        adSet: {
          select: {
            dailyBudget: true,
            campaign: { select: { id: true, advertiserId: true, budget: true, spent: true } },
          },
        },
      },
    });
    if (!ad || ad.creativeId !== body.creativeId || ad.adSet.campaign.id !== body.campaignId) {
      return NextResponse.json({ error: 'Ad not found.' }, { status: 404 });
    }

    const dedupeSince = new Date(Date.now() - 15 * 60 * 1000);
    const recentSame = await prisma.adImpression.findFirst({
      where: {
        userId: user.id,
        creativeId: body.creativeId,
        placement: body.placement,
        impressedAt: { gte: dedupeSince },
      },
      orderBy: { impressedAt: 'desc' },
      select: { id: true },
    });
    if (recentSame) {
      return NextResponse.json({
        id: recentSame.id,
        cost: 0,
        deduped: true,
        clickToken: body.clickToken ?? null,
      });
    }

    const impression = await prisma.adImpression.create({
      data: {
        campaignId: body.campaignId,
        creativeId: body.creativeId,
        userId: user.id,
        ipHash,
        userAgent: request.headers.get('user-agent')?.slice(0, 500) ?? null,
        placement: body.placement,
        pageUrl: body.pageUrl || '/feed',
        clickToken: body.clickToken ?? null,
      },
    });

    const campaign = ad.adSet.campaign;
    // budget <= 0 = unlimited lifetime; still charge auction/fallback per impression.
    const remaining =
      campaign.budget > 0 ? Math.max(0, campaign.budget - campaign.spent) : Number.POSITIVE_INFINITY;
    const auctionCost = body.clearingPrice != null ? Math.max(0.01, body.clearingPrice) : null;
    const fallback = 0.01;
    const requested =
      remaining > 0
        ? Math.min(
            Number.isFinite(remaining) ? remaining : auctionCost ?? fallback,
            auctionCost ?? fallback,
          )
        : 0;

    const { charged } = await chargeAdDelivery({
      advertiserUserId: campaign.advertiserId,
      campaignId: body.campaignId,
      adSetId: ad.adSetId,
      creativeId: body.creativeId,
      impressionId: impression.id,
      amount: requested,
      reason: 'IMPRESSION',
    });

    await prisma.adCreative.update({
      where: { id: body.creativeId },
      data: { impressions: { increment: 1 } },
    });
    await prisma.adCampaign.update({
      where: { id: body.campaignId },
      data: { impressions: { increment: 1 } },
    });

    return NextResponse.json({ id: impression.id, cost: charged });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads/impressions]', error);
    return NextResponse.json({ error: 'Failed to record impression.' }, { status: 500 });
  }
}
