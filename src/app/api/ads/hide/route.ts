import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  adId: z.string().min(1),
});

/** POST /api/ads/hide — hide an ad from the viewer's feed. */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = bodySchema.parse(await request.json());
    const ad = await prisma.ad.findUnique({ where: { id: body.adId }, select: { id: true } });
    if (!ad) return NextResponse.json({ error: 'Ad not found.' }, { status: 404 });

    await prisma.adHide.upsert({
      where: { userId_adId: { userId: user.id, adId: body.adId } },
      create: { userId: user.id, adId: body.adId },
      update: {},
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads/hide]', error);
    return NextResponse.json({ error: 'Failed to hide ad.' }, { status: 500 });
  }
}

/** DELETE /api/ads/hide — undo hide. */
export async function DELETE(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = bodySchema.parse(await request.json());
    await prisma.adHide.deleteMany({
      where: { userId: user.id, adId: body.adId },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[DELETE /api/ads/hide]', error);
    return NextResponse.json({ error: 'Failed to unhide ad.' }, { status: 500 });
  }
}
