import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { getBusinessPageInsights, type InsightsContentTab } from '@/lib/analytics/business-page-insights';
import { parseInsightsPeriod } from '@/lib/analytics/insights-period';

export const dynamic = 'force-dynamic';

const VALID_TABS: InsightsContentTab[] = ['all', 'page', 'posts', 'photos', 'videos'];

// GET /api/analytics/business-pages/[id]/insights?tab=all&period=28
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const page = await prisma.businessPage.findUnique({ where: { id }, select: { ownerId: true } });
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.ownerId !== userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const searchParams = new URL(request.url).searchParams;
    const tabParam = searchParams.get('tab') ?? 'all';
    const tab = VALID_TABS.includes(tabParam as InsightsContentTab)
      ? (tabParam as InsightsContentTab)
      : 'all';
    const period = parseInsightsPeriod(searchParams.get('period'));

    const insights = await getBusinessPageInsights(id, tab, period);
    if (!insights) return NextResponse.json({ error: 'Page not found' }, { status: 404 });

    return NextResponse.json(insights);
  } catch (error) {
    console.error('[GET /api/analytics/business-pages/[id]/insights]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
