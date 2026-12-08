import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware';
import prisma from '@/lib/prisma/prisma';

export const dynamic = 'force-dynamic';

/**
 * GET /api/analytics/admin/advertiser
 * Advertiser Performance dashboard data. Admin only.
 */
export async function GET(_req: NextRequest) {
  try {
    const authResult = await requireAuth(_req, 'analytics.view');
    if (!authResult.success) {
      const status = authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401;
      return NextResponse.json({ error: authResult.error!.message }, { status });
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [campaigns, platformAgg] = await Promise.all([
      prisma.adCampaign.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          name: true,
          status: true,
          impressions: true,
          clicks: true,
          conversions: true,
          startDate: true,
          endDate: true,
          AdCampaignMetrics: {
            where: { date: { gte: thirtyDaysAgo } },
            orderBy: { date: 'desc' },
            take: 1,
            select: {
              viewabilityRate: true,
              interactionRate: true,
              skipRate: true,
              frequencyFatigueScore: true,
              audienceSegmentMatchRate: true,
              adLoadImpact: true,
              conversions: true,
              avgTimeToConversionHours: true,
            },
          },
        },
      }),

      // Platform-wide averages across all recent metrics
      prisma.adCampaignMetrics.aggregate({
        where: { date: { gte: thirtyDaysAgo } },
        _avg: {
          viewabilityRate: true,
          interactionRate: true,
          skipRate: true,
          frequencyFatigueScore: true,
          audienceSegmentMatchRate: true,
          adLoadImpact: true,
        },
        _sum: { impressions: true, clicks: true, conversions: true },
        _count: { id: true },
      }),
    ]);

    const round3 = (n: number | null | undefined) => Math.round((n ?? 0) * 1000) / 1000;

    const formattedCampaigns = campaigns.map((c) => {
      const latest = c.AdCampaignMetrics[0];
      return {
        id: c.id,
        name: c.name,
        status: c.status,
        startDate: c.startDate.toISOString().slice(0, 10),
        endDate: c.endDate?.toISOString().slice(0, 10) ?? null,
        totalImpressions: c.impressions,
        totalClicks: c.clicks,
        totalConversions: c.conversions,
        // Latest daily snapshot — null if script hasn't run yet
        metrics: latest
          ? {
              viewabilityRate: round3(latest.viewabilityRate),
              interactionRate: round3(latest.interactionRate),
              skipRate: round3(latest.skipRate),
              frequencyFatigueScore: round3(latest.frequencyFatigueScore),
              audienceSegmentMatchRate: round3(latest.audienceSegmentMatchRate),
              adLoadImpact: round3(latest.adLoadImpact),
              conversions: latest.conversions,
              avgTimeToConversionHours: round3(latest.avgTimeToConversionHours),
            }
          : null,
      };
    });

    return NextResponse.json({
      campaigns: formattedCampaigns,
      platformAverages: {
        viewabilityRate: round3(platformAgg._avg.viewabilityRate),
        interactionRate: round3(platformAgg._avg.interactionRate),
        skipRate: round3(platformAgg._avg.skipRate),
        frequencyFatigueScore: round3(platformAgg._avg.frequencyFatigueScore),
        audienceSegmentMatchRate: round3(platformAgg._avg.audienceSegmentMatchRate),
        adLoadImpact: round3(platformAgg._avg.adLoadImpact),
        totalImpressions: platformAgg._sum.impressions ?? 0,
        totalClicks: platformAgg._sum.clicks ?? 0,
        totalConversions: platformAgg._sum.conversions ?? 0,
        campaignsTracked: platformAgg._count.id,
      },
    });
  } catch (error) {
    console.error('[advertiser] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
