import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { visibleUserWhere } from '@/lib/user-blocks';

export const dynamic = 'force-dynamic';

// GET /api/business-pages/discover — suggested approved pages to follow
export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const limit = Math.min(Number(searchParams.get('limit') ?? 24), 48);

    const pages = await prisma.businessPage.findMany({
      where: {
        status: 'APPROVED',
        ownerId: { not: userId },
        owner: visibleUserWhere(userId),
      },
      orderBy: [{ followersCount: 'desc' }, { createdAt: 'desc' }],
      take: limit,
      select: {
        id: true,
        name: true,
        category: true,
        bio: true,
        logo: true,
        coverPhoto: true,
        followersCount: true,
        location: true,
        follows: {
          where: { userId },
          select: { id: true },
        },
        _count: { select: { follows: true, posts: true } },
      },
    });

    const suggestions = pages.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      bio: p.bio,
      logo: p.logo,
      coverPhoto: p.coverPhoto,
      location: p.location,
      followersCount: p._count.follows,
      postsCount: p._count.posts,
      isFollowing: p.follows.length > 0,
    }));

    return NextResponse.json({ pages: suggestions });
  } catch (error) {
    console.error('[GET /api/business-pages/discover]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
