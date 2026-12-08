import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  impressionId: z.number().int().positive().optional(),
  campaignId: z.number().int().positive(),
  creativeId: z.number().int().positive(),
  adId: z.string().min(1),
});

/** POST /api/ads/likes — like a sponsored ad (feeds ranking + performance). */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = bodySchema.parse(await request.json());

    if (body.impressionId) {
      const updated = await prisma.adImpression.updateMany({
        where: { id: body.impressionId, userId: user.id, liked: false },
        data: { liked: true, likedAt: new Date() },
      });
      if (updated.count === 0) {
        // Already liked this impression, or not found — still idempotent OK
        return NextResponse.json({ success: true, alreadyLiked: true });
      }
    } else {
      // Fallback: like most recent unmatched impression for this user+creative
      const recent = await prisma.adImpression.findFirst({
        where: { userId: user.id, creativeId: body.creativeId, liked: false },
        orderBy: { impressedAt: 'desc' },
      });
      if (recent) {
        await prisma.adImpression.update({
          where: { id: recent.id },
          data: { liked: true, likedAt: new Date() },
        });
      }
    }

    await prisma.adCreative.update({
      where: { id: body.creativeId },
      data: { likes: { increment: 1 } },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads/likes]', error);
    return NextResponse.json({ error: 'Failed to record like.' }, { status: 500 });
  }
}
