import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { BUSINESS_PAGE_STATUS } from '@/lib/businessPageStatus';
import { emitServerAnalyticsEvent } from '@/lib/analytics/server-event';
import { CONTENT_SOURCE, CONTENT_TYPE, EVENTS } from '@/lib/analytics-events';
import { areUsersBlocked } from '@/lib/user-blocks';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export const dynamic = 'force-dynamic';

// POST /api/business-pages/[id]/follow — toggle follow/unfollow
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const { id } = await params;
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const page = await prisma.businessPage.findUnique({
      where: { id },
      select: { id: true, name: true, ownerId: true, status: true },
    });
    if (!page) return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    if (await areUsersBlocked(userId, page.ownerId)) {
      return NextResponse.json({ error: 'Page not found' }, { status: 404 });
    }

    let followSource: (typeof CONTENT_SOURCE)[keyof typeof CONTENT_SOURCE] = CONTENT_SOURCE.BUSINESS_PAGE;
    try {
      const body = await request.json();
      if (body?.source === 'discover') followSource = CONTENT_SOURCE.PAGES_DISCOVER;
    } catch {
      // empty body is fine
    }

    const existing = await prisma.businessPageFollow.findUnique({
      where: { userId_pageId: { userId, pageId: id } },
    });

    if (existing) {
      // Unfollow
      await prisma.businessPageFollow.delete({
        where: { userId_pageId: { userId, pageId: id } },
      });
      await prisma.businessPage.update({
        where: { id },
        data: { followersCount: { decrement: 1 } },
      });
      emitServerAnalyticsEvent({
        event_name: EVENTS.BUSINESS_PAGE_FOLLOW_REMOVED,
        user_id: userId,
        content_id: id,
        creator_id: page.ownerId,
        properties: {
          page_id: id,
          page_name: page.name,
          followed_from: followSource,
          object_type: CONTENT_TYPE.BUSINESS_PAGE,
        },
      });
      return NextResponse.json({ following: false });
    }

    if (page.status !== BUSINESS_PAGE_STATUS.APPROVED) {
      return NextResponse.json({ error: 'This page is not available to follow' }, { status: 400 });
    }

    const followedPage = await prisma.businessPageFollow.create({
      data: { userId, pageId: id },
    });
    await recordUserActivation(userId, 'follow_added', followedPage.createdAt);
    await prisma.businessPage.update({
      where: { id },
      data: { followersCount: { increment: 1 } },
    });
    emitServerAnalyticsEvent({
      event_name: EVENTS.BUSINESS_PAGE_FOLLOW_ADDED,
      user_id: userId,
      content_id: id,
      creator_id: page.ownerId,
      properties: {
        page_id: id,
        page_name: page.name,
        followed_from: followSource,
        object_type: CONTENT_TYPE.BUSINESS_PAGE,
      },
    });
    return NextResponse.json({ following: true });
  } catch (error) {
    console.error('[POST /api/business-pages/[id]/follow]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
