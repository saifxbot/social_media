import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { useUserIsAdmin } from '@/hooks/useUserIsAdmin';

export const dynamic = 'force-dynamic';

/**
 * Legacy approve/reject endpoint.
 * Prefer `/api/admin/business-pages/[id]/approve` and `.../reject`.
 * Kept for compatibility; admin-only (owner self-approve removed).
 */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    await useUserIsAdmin();
    const { id } = await params;

    const page = await prisma.businessPage.findUnique({ where: { id } });
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (page.status !== 'PENDING') {
      return NextResponse.json({ error: 'Page is no longer pending' }, { status: 400 });
    }

    const body = await request.json();
    const { action, rejectionReason } = body; // action: 'APPROVE' | 'REJECT'

    if (!['APPROVE', 'REJECT'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }

    const updated = await prisma.businessPage.update({
      where: { id },
      data: {
        status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        rejectionReason:
          action === 'REJECT' ? (rejectionReason ?? 'Did not meet community guidelines') : null,
      },
    });

    return NextResponse.json({ page: updated });
  } catch (error) {
    console.error('[POST /api/business-pages/[id]/approve]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
