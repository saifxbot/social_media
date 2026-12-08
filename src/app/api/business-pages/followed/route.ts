import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';

export const dynamic = 'force-dynamic';

// GET /api/business-pages/followed — pages the current user follows
export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const follows = await prisma.businessPageFollow.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        page: {
          select: {
            id: true,
            name: true,
            category: true,
            status: true,
            logo: true,
            coverPhoto: true,
            followersCount: true,
            bio: true,
            _count: { select: { follows: true, posts: true } },
          },
        },
      },
    });

    const pages = follows
      .filter((f) => f.page.status === 'APPROVED')
      .map((f) => ({
        id: f.page.id,
        name: f.page.name,
        category: f.page.category,
        logo: f.page.logo,
        coverPhoto: f.page.coverPhoto,
        bio: f.page.bio,
        followersCount: f.page._count.follows,
        postsCount: f.page._count.posts,
        followedAt: f.createdAt.toISOString(),
        isFollowing: true,
      }));

    return NextResponse.json({ pages });
  } catch (error) {
    console.error('[GET /api/business-pages/followed]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
