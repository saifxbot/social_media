import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { getBusinessPageAnalytics } from '@/lib/analytics/business-page-metrics';

export const dynamic = 'force-dynamic';

// GET /api/analytics/business-pages/[id]/overview
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const page = await prisma.businessPage.findUnique({
      where: { id },
      select: { ownerId: true },
    });

    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.ownerId !== userId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const analytics = await getBusinessPageAnalytics(id);
    if (!analytics) return NextResponse.json({ error: 'Page not found' }, { status: 404 });

    return NextResponse.json(analytics);
  } catch (error) {
    console.error('[GET /api/analytics/business-pages/[id]/overview]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
