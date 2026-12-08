import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import type { BusinessPageFollower } from '@/lib/businessPage/followers';
import { getUserId } from '@/lib/auth/getUserId';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';

export const dynamic = 'force-dynamic';

// GET /api/business-pages/[id]/followers
export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const viewerId = await getUserId(request);
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const businessPage = await prisma.businessPage.findUnique({
      where: { id },
      select: { id: true, ownerId: true },
    });
    if (!businessPage) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (viewerId && (await areUsersBlocked(viewerId, businessPage.ownerId))) {
      return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    }

    const where = {
      pageId: id,
      user: {
        name: { not: null },
        username: { not: null },
        ...visibleUserWhere(viewerId ?? undefined),
      },
    };

    const [follows, total] = await Promise.all([
      prisma.businessPageFollow.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              username: true,
              profilePhoto: true,
            },
          },
        },
      }),
      prisma.businessPageFollow.count({ where }),
    ]);

    const followers: BusinessPageFollower[] = follows.map((follow) => ({
      userId: follow.user.id,
      name: follow.user.name!,
      username: follow.user.username!,
      profilePhoto: fileNameToUrl(follow.user.profilePhoto),
      followedAt: follow.createdAt.toISOString(),
    }));

    return NextResponse.json({ followers, total, page, limit });
  } catch (error) {
    console.error('[GET /api/business-pages/[id]/followers]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
