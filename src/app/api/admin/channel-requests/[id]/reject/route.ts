import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { auth, errorResponse } = await requireAdminPermission(req, 'content.view');
  if (errorResponse) return errorResponse;
  const adminId = auth!.admin.id;

  try {

    const requestId = parseInt(params.id, 10);
    if (isNaN(requestId)) return NextResponse.json({ error: 'Invalid request id' }, { status: 400 });

    const { reason } = await req.json().catch(() => ({ reason: '' }));

    const channelRequest = await prisma.channelRequest.findUnique({ where: { id: requestId } });
    if (!channelRequest) return NextResponse.json({ error: 'Request not found' }, { status: 404 });
    if (channelRequest.status !== 'PENDING') {
      return NextResponse.json({ error: 'Request is no longer pending' }, { status: 400 });
    }

    await prisma.channelRequest.update({
      where: { id: requestId },
      data: {
        status: 'REJECTED',
        reviewedAt: new Date(),
        reviewedBy: adminId,
        rejectionReason: reason || null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error rejecting channel request:', error);
    return NextResponse.json({ error: 'Failed to reject request' }, { status: 500 });
  }
}
