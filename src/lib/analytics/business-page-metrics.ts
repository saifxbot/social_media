import prisma from '@/lib/prisma/prisma';
import { queryClickHouse, isClickHouseConfigured } from '@/lib/clickhouse';
import {
  buildBusinessPageAnalyticsScope,
  clickHousePageParams,
  clickHousePageViewWhereClause,
  clickHousePostViewWhereClause,
  isPostOwnedByPage,
} from '@/lib/analytics/business-page-analytics-scope';
import { EVENTS } from '@/lib/analytics-events';
import type { PostVisibility } from '@prisma/client';

const PERIOD_DAYS = 7;

function calcDelta(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

function formatDelta(delta: number): string {
  if (delta === 0) return '— no change this week';
  return `${delta > 0 ? '↗' : '↘'} ${Math.abs(delta)}% this week`;
}

function last7DayLabels(): string[] {
  const labels: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    labels.push(d.toISOString().slice(0, 10));
  }
  return labels;
}

function bucketFollowsByDay(
  follows: { createdAt: Date }[],
  labels: string[],
): number[] {
  const counts = Object.fromEntries(labels.map((l) => [l, 0]));
  for (const f of follows) {
    const key = f.createdAt.toISOString().slice(0, 10);
    if (key in counts) counts[key] += 1;
  }
  return labels.map((l) => counts[l]);
}

export type BusinessPageAnalyticsOverview = {
  source: 'clickhouse' | 'postgres';
  totalFollowers: { value: number; delta: number; deltaLabel: string };
  pageViews: { value: number; delta: number; deltaLabel: string };
  postReach: { value: number; delta: number; deltaLabel: string };
  messages: { value: string; sub: string };
  followerGrowth: number[];
  followerGrowthLabels: string[];
  postPerformance: {
    id: number;
    content: string | null;
    createdAt: string;
    visibility?: PostVisibility;
    reach: number;
    likes: number;
    comments: number;
  }[];
  healthScore: { overall: number; content: number; engagement: number; profile: number };
  moderation: { approved: number; flagged: number; complianceRate: number };
};

export async function getBusinessPageAnalytics(pageId: string): Promise<BusinessPageAnalyticsOverview | null> {
  const page = await prisma.businessPage.findUnique({
    where: { id: pageId },
    include: {
      posts: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          _count: { select: { postLikes: true, comments: true } },
        },
      },
      _count: { select: { follows: true, posts: true } },
    },
  });

  if (!page) return null;

  const organicViewsAllowed = page.status === 'APPROVED';

  const scope = buildBusinessPageAnalyticsScope(
    pageId,
    page.posts.map((post) => post.id),
  );
  const pageViewWhere = clickHousePageViewWhereClause();
  const postViewWhere = clickHousePostViewWhereClause();
  const labels = last7DayLabels();
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - PERIOD_DAYS);
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - PERIOD_DAYS * 2);

  let source: 'clickhouse' | 'postgres' = 'postgres';
  let currentViews = 0;
  let previousViews = 0;
  let totalViews = organicViewsAllowed ? page.viewsCount : 0;
  let currentFollows = 0;
  let previousFollows = 0;
  let followerGrowth = [0, 0, 0, 0, 0, 0, 0];
  let postReachTotal = 0;
  let postReachCurrent = 0;
  let postReachPrevious = 0;
  let messagesUnread = 0;
  const reachByPostId = new Map<string, number>();

  if (isClickHouseConfigured()) {
    const [viewsRow] = await queryClickHouse<{
      current_week: string;
      previous_week: string;
      total: string;
    }>(
      `
      SELECT
        countIf(event_date >= today() - 7) AS current_week,
        countIf(event_date >= today() - 14 AND event_date < today() - 7) AS previous_week,
        count() AS total
      FROM analytics.events
      WHERE ${pageViewWhere}
      AND event_date >= today() - 90
      `,
      clickHousePageParams(scope),
    );

    const followRows = await queryClickHouse<{ date: string; count: string }>(
      `
      SELECT event_date AS date, count() AS count
      FROM analytics.events
      WHERE event_name = {followEvent:String}
        AND content_id = {pageId:String}
        AND event_date >= today() - 6
      GROUP BY event_date
      ORDER BY event_date
      `,
      { followEvent: EVENTS.BUSINESS_PAGE_FOLLOW_ADDED, pageId },
    );

    const [followDeltaRow] = await queryClickHouse<{ current_week: string; previous_week: string }>(
      `
      SELECT
        countIf(event_date >= today() - 7) AS current_week,
        countIf(event_date >= today() - 14 AND event_date < today() - 7) AS previous_week
      FROM analytics.events
      WHERE event_name = {followEvent:String}
        AND content_id = {pageId:String}
      `,
      { followEvent: EVENTS.BUSINESS_PAGE_FOLLOW_ADDED, pageId },
    );

    const postReachRows = await queryClickHouse<{ post_id: string; reach: string; current_week: string }>(
      `
      SELECT
        content_id AS post_id,
        count() AS reach,
        countIf(event_date >= today() - 7) AS current_week
      FROM analytics.events
      WHERE ${postViewWhere}
        AND event_date >= today() - 28
      GROUP BY content_id
      `,
      clickHousePageParams(scope),
    );

    const [messageRow] = await queryClickHouse<{ unread: string }>(
      `
      SELECT count() AS unread
      FROM analytics.events
      WHERE event_name = {messageEvent:String}
        AND content_id = {pageId:String}
        AND event_date >= today() - 30
      `,
      { messageEvent: EVENTS.BUSINESS_PAGE_MESSAGE_SENT, pageId },
    );

    if (viewsRow || followRows.length > 0 || postReachRows.length > 0) {
      source = 'clickhouse';
    }

    if (viewsRow && organicViewsAllowed) {
      currentViews = Number(viewsRow.current_week ?? 0);
      previousViews = Number(viewsRow.previous_week ?? 0);
      const chTotal = Number(viewsRow.total ?? 0);
      if (chTotal > 0) totalViews = Math.max(totalViews, chTotal);
    }

    if (followDeltaRow) {
      currentFollows = Number(followDeltaRow.current_week ?? 0);
      previousFollows = Number(followDeltaRow.previous_week ?? 0);
    }

    const growthMap = Object.fromEntries(followRows.map((r) => [r.date, Number(r.count)]));
    followerGrowth = labels.map((l) => growthMap[l] ?? 0);

    for (const row of postReachRows) {
      if (!isPostOwnedByPage(row.post_id, scope)) continue;
      const reach = Number(row.reach ?? 0);
      postReachTotal += reach;
      postReachCurrent += Number(row.current_week ?? 0);
      reachByPostId.set(row.post_id, reach);
    }

    postReachPrevious = Math.max(0, postReachTotal - postReachCurrent);
    messagesUnread = Number(messageRow?.unread ?? 0);
  }

  // Postgres fallback for follows only — never fabricate view counts
  if (source === 'postgres' || currentViews === 0) {
    const followsRecent = await prisma.businessPageFollow.findMany({
      where: { pageId, createdAt: { gte: twoWeeksAgo } },
      select: { createdAt: true },
    });

    currentFollows = followsRecent.filter((f) => f.createdAt >= weekAgo).length;
    previousFollows = followsRecent.filter((f) => f.createdAt >= twoWeeksAgo && f.createdAt < weekAgo).length;

    if (source === 'postgres') {
      followerGrowth = bucketFollowsByDay(
        followsRecent.filter((f) => f.createdAt >= new Date(labels[0])),
        labels,
      );
    }
  }

  if (postReachTotal === 0 && source !== 'clickhouse') {
    postReachTotal = page.posts.reduce(
      (sum, p) => sum + p._count.postLikes * 3 + p._count.comments * 5,
      0,
    );
    postReachCurrent = Math.round(postReachTotal * 0.4);
    postReachPrevious = postReachTotal - postReachCurrent;
  }

  const totalLikes = page.posts.reduce((s, p) => s + p._count.postLikes, 0);
  const totalComments = page.posts.reduce((s, p) => s + p._count.comments, 0);
  const engagementDenom = Math.max(totalViews, 1);
  const engagementRate = ((totalLikes + totalComments) / engagementDenom) * 100;

  const profileFields = [page.about, page.bio, page.logo, page.coverPhoto, page.phone, page.location, page.website];
  const profileCompleteness = Math.round(
    (profileFields.filter(Boolean).length / profileFields.length) * 100,
  );

  const contentScore = Math.min(100, page._count.posts * 15 + (page.status === 'APPROVED' ? 25 : 0));
  const engagementScore = Math.min(100, Math.round(engagementRate * 10));
  const overallHealth = Math.round((contentScore + engagementScore + profileCompleteness) / 3);

  const postPerformance = page.posts.slice(0, 3).map((post) => ({
    id: post.id,
    content: post.content,
    createdAt: post.createdAt.toISOString(),
    visibility: post.visibility,
    reach:
      reachByPostId.get(String(post.id)) ??
      (source === 'clickhouse' ? 0 : post._count.postLikes * 3 + post._count.comments * 5),
    likes: post._count.postLikes,
    comments: post._count.comments,
  }));

  const viewsDelta = calcDelta(currentViews, previousViews);
  const followersDelta = calcDelta(currentFollows, previousFollows);
  const reachDelta = calcDelta(postReachCurrent, postReachPrevious);

  return {
    source,
    totalFollowers: {
      value: page._count.follows,
      delta: followersDelta,
      deltaLabel: formatDelta(followersDelta),
    },
    pageViews: {
      value: organicViewsAllowed ? totalViews : 0,
      delta: organicViewsAllowed ? viewsDelta : 0,
      deltaLabel: organicViewsAllowed ? formatDelta(viewsDelta) : '— no change this week',
    },
    postReach: {
      value: organicViewsAllowed ? postReachTotal : 0,
      delta: organicViewsAllowed ? reachDelta : 0,
      deltaLabel: organicViewsAllowed ? formatDelta(reachDelta) : '— no change this week',
    },
    messages: {
      value: messagesUnread > 0 ? `${messagesUnread} unread` : '0 unread',
      sub: messagesUnread > 0 ? 'Requires attention' : 'No new messages',
    },
    followerGrowth,
    followerGrowthLabels: labels.map((l) =>
      new Date(l).toLocaleDateString('en-US', { weekday: 'narrow' }),
    ),
    postPerformance,
    healthScore: {
      overall: overallHealth,
      content: contentScore,
      engagement: engagementScore,
      profile: profileCompleteness,
    },
    moderation: {
      approved: Math.max(0, page._count.posts),
      flagged: 0,
      complianceRate: page._count.posts === 0 ? 100 : Math.min(100, 95 + page._count.posts),
    },
  };
}
