import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';

export const dynamic = 'force-dynamic';

// POST /api/business-pages/[id]/view — increment view counter (Postgres fallback + complements ClickHouse)
export async function POST(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;

    const page = await prisma.businessPage.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.status !== 'APPROVED') {
      return NextResponse.json({ ok: true, skipped: true });
    }

    await prisma.businessPage.update({
      where: { id },
      data: { viewsCount: { increment: 1 } },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[POST /api/business-pages/[id]/view]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
