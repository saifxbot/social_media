import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { rejectIfFeatureDisabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  content: z.string().trim().min(1).max(2000),
});

/** GET /api/ads/[adId]/comments */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ adId: string }> }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { adId } = await params;
  const ad = await prisma.ad.findUnique({ where: { id: adId }, select: { id: true } });
  if (!ad) return NextResponse.json({ error: 'Ad not found.' }, { status: 404 });

  const comments = await prisma.adComment.findMany({
    where: { adId },
    orderBy: { createdAt: 'asc' },
    take: 100,
    select: {
      id: true,
      adId: true,
      content: true,
      createdAt: true,
      user: { select: { id: true, name: true, username: true, profilePhoto: true } },
    },
  });

  return NextResponse.json({
    comments: comments.map((c) => ({
      ...c,
      user: {
        ...c.user,
        profilePhoto: fileNameToUrl(c.user.profilePhoto),
      },
    })),
  });
}

/** POST /api/ads/[adId]/comments */
export async function POST(request: NextRequest, { params }: { params: Promise<{ adId: string }> }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const blocked = await rejectIfSanctioned(user.id);
  if (blocked) return blocked;
  const disabled = await rejectIfFeatureDisabled(FeatureFlagKey.COMMENTS_ENABLED);
  if (disabled) return disabled;

  try {
    const { adId } = await params;
    const body = createSchema.parse(await request.json());

    const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
    const moderation = await moderateContent(body.content);
    if (!moderation.allowed) {
      return NextResponse.json(
        { error: getModerationErrorMessage(moderation) },
        { status: 422 },
      );
    }

    const ad = await prisma.ad.findUnique({ where: { id: adId }, select: { id: true } });
    if (!ad) return NextResponse.json({ error: 'Ad not found.' }, { status: 404 });

    const comment = await prisma.adComment.create({
      data: {
        adId,
        userId: user.id,
        content: body.content,
      },
      select: {
        id: true,
        adId: true,
        content: true,
        createdAt: true,
        user: { select: { id: true, name: true, username: true, profilePhoto: true } },
      },
    });

    return NextResponse.json(
      {
        comment: {
          ...comment,
          user: {
            ...comment.user,
            profilePhoto: fileNameToUrl(comment.user.profilePhoto),
          },
        },
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads/[adId]/comments]', error);
    return NextResponse.json({ error: 'Failed to post comment.' }, { status: 500 });
  }
}
