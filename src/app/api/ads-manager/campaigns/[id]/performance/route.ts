import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { verifyAccessToCampaign } from '@/app/api/ads-manager/campaigns/verifyAccessToCampaign';

export const dynamic = 'force-dynamic';

type DayBucket = {
  date: string;
  label: string;
  impressions: number;
  clicks: number;
  likes: number;
  conversions: number;
  spend: number;
};

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function buildEmptySeries(days: number): DayBucket[] {
  const out: DayBucket[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    out.push({
      date: dayKey(d),
      label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      impressions: 0,
      clicks: 0,
      likes: 0,
      conversions: 0,
      spend: 0,
    });
  }
  return out;
}

/**
 * GET /api/ads-manager/campaigns/[id]/performance
 * ?scope=campaign|adSet|ad&entityId=&days=14
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { id } = await params;
  const campaignId = parseInt(id, 10);
  if (!Number.isFinite(campaignId)) {
    return NextResponse.json({ error: 'Invalid campaign.' }, { status: 400 });
  }
  if (!(await verifyAccessToCampaign(campaignId))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const scope = (request.nextUrl.searchParams.get('scope') || 'campaign') as 'campaign' | 'adSet' | 'ad';
  const entityId = request.nextUrl.searchParams.get('entityId');
  const days = Math.min(90, Math.max(7, Number(request.nextUrl.searchParams.get('days') || 14)));
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (days - 1));

  const campaign = await prisma.adCampaign.findUnique({
    where: { id: campaignId },
    select: {
      id: true,
      name: true,
      status: true,
      objective: true,
      spent: true,
      budget: true,
      currency: true,
      impressions: true,
      clicks: true,
      adSets: {
        select: {
          id: true,
          name: true,
          status: true,
          ads: {
            select: {
              id: true,
              name: true,
              status: true,
              creativeId: true,
              creative: { select: { id: true, likes: true, impressions: true, clicks: true, headline: true } },
            },
          },
        },
      },
    },
  });
  if (!campaign) return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });

  const currency = (campaign.currency || 'USD').toUpperCase();

  let creativeIds: number[] | null = null;
  let title = campaign.name;
  let subtitle = 'Campaign performance';

  if (scope === 'adSet') {
    if (!entityId) return NextResponse.json({ error: 'entityId required for ad set scope.' }, { status: 400 });
    const set = campaign.adSets.find((s) => s.id === entityId);
    if (!set) return NextResponse.json({ error: 'Ad set not found.' }, { status: 404 });
    creativeIds = set.ads.map((a) => a.creativeId).filter((id): id is number => id != null);
    title = set.name;
    subtitle = 'Ad set performance';
  } else if (scope === 'ad') {
    if (!entityId) return NextResponse.json({ error: 'entityId required for ad scope.' }, { status: 400 });
    const ad = campaign.adSets.flatMap((s) => s.ads).find((a) => a.id === entityId);
    if (!ad?.creativeId) return NextResponse.json({ error: 'Ad not found.' }, { status: 404 });
    creativeIds = [ad.creativeId];
    title = ad.name;
    subtitle = 'Ad performance';
  }

  const impressions = await prisma.adImpression.findMany({
    where: {
      campaignId,
      impressedAt: { gte: since },
      ...(creativeIds ? { creativeId: { in: creativeIds.length ? creativeIds : [-1] } } : {}),
    },
    select: {
      impressedAt: true,
      clicked: true,
      liked: true,
      converted: true,
      creativeId: true,
    },
  });

  const series = buildEmptySeries(days);
  const index = new Map(series.map((s, i) => [s.date, i]));
  for (const row of impressions) {
    const key = dayKey(row.impressedAt);
    const i = index.get(key);
    if (i == null) continue;
    series[i].impressions += 1;
    if (row.clicked) series[i].clicks += 1;
    if (row.liked) series[i].likes += 1;
    if (row.converted) series[i].conversions += 1;
  }

  // Approximate daily spend from campaign spent spread by impression share (MVP).
  const totalImps = series.reduce((n, s) => n + s.impressions, 0) || 1;
  for (const point of series) {
    point.spend = Number(((campaign.spent * point.impressions) / totalImps).toFixed(2));
  }

  const totals = {
    impressions: series.reduce((n, s) => n + s.impressions, 0),
    clicks: series.reduce((n, s) => n + s.clicks, 0),
    likes: series.reduce((n, s) => n + s.likes, 0),
    conversions: series.reduce((n, s) => n + s.conversions, 0),
    spend: campaign.spent,
    budget: campaign.budget,
    ctr: 0,
    cvr: 0,
    engagementRate: 0,
  };
  totals.ctr = totals.impressions ? Number(((totals.clicks / totals.impressions) * 100).toFixed(2)) : 0;
  totals.cvr = totals.clicks ? Number(((totals.conversions / totals.clicks) * 100).toFixed(2)) : 0;
  totals.engagementRate = totals.impressions
    ? Number((((totals.clicks + totals.likes) / totals.impressions) * 100).toFixed(2))
    : 0;

  const breakdown =
    scope === 'campaign'
      ? campaign.adSets.map((set) => {
          const setCreativeIds = new Set(
            set.ads.map((a) => a.creativeId).filter((id): id is number => id != null),
          );
          const setImps = impressions.filter((r) => setCreativeIds.has(r.creativeId));
          const imps = setImps.length;
          const clicks = setImps.filter((r) => r.clicked).length;
          const likes = setImps.filter((r) => r.liked).length;
          return {
            id: set.id,
            name: set.name,
            type: 'adSet' as const,
            status: set.status,
            impressions: imps,
            clicks,
            likes,
            ctr: imps ? Number(((clicks / imps) * 100).toFixed(2)) : 0,
          };
        })
      : scope === 'adSet' && entityId
        ? (campaign.adSets.find((s) => s.id === entityId)?.ads ?? []).map((ad) => {
            const imps = impressions.filter((r) => r.creativeId === ad.creativeId).length;
            const clicks = impressions.filter((r) => r.creativeId === ad.creativeId && r.clicked).length;
            const likes = impressions.filter((r) => r.creativeId === ad.creativeId && r.liked).length;
            return {
              id: ad.id,
              name: ad.name,
              type: 'ad' as const,
              status: ad.status,
              impressions: imps,
              clicks,
              likes,
              ctr: imps ? Number(((clicks / imps) * 100).toFixed(2)) : 0,
            };
          })
        : [];

  if (request.nextUrl.searchParams.get('format') === 'csv') {
    const header = 'date,impressions,clicks,likes,conversions,spend,currency\n';
    const rows = series
      .map(
        (d) =>
          `${d.date},${d.impressions},${d.clicks},${d.likes},${d.conversions},${d.spend.toFixed(4)},${currency}`,
      )
      .join('\n');
    const totalsLine = `\nTOTALS,${totals.impressions},${totals.clicks},${totals.likes},${totals.conversions},${totals.spend.toFixed(4)},${currency}`;
    return new NextResponse(header + rows + totalsLine + '\n', {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="campaign-${campaignId}-performance.csv"`,
      },
    });
  }

  return NextResponse.json({
    campaignId,
    scope,
    entityId: entityId || String(campaignId),
    title,
    subtitle,
    days,
    currency,
    totals,
    series,
    breakdown,
    entities: {
      campaign: { id: campaign.id, name: campaign.name, status: campaign.status },
      adSets: campaign.adSets.map((s) => ({ id: s.id, name: s.name, status: s.status })),
      ads: campaign.adSets.flatMap((s) =>
        s.ads.map((a) => ({ id: a.id, name: a.name, status: a.status, adSetId: s.id })),
      ),
    },
  });
}
