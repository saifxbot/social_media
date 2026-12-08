import prisma from '@/lib/prisma/prisma';
import { queryClickHouse, isClickHouseConfigured } from '@/lib/clickhouse';
import { EVENTS } from '@/lib/analytics-events';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import {
  buildBusinessPageAnalyticsScope,
  clickHousePageFollowWhereClause,
  clickHousePageParams,
  clickHousePageViewWhereClause,
  clickHousePostEngagementWhereClause,
  clickHousePostViewWhereClause,
  isPostOwnedByPage,
} from '@/lib/analytics/business-page-analytics-scope';
import {
  DEFAULT_INSIGHTS_PERIOD,
  aggregateDailyTrendForPeriod,
  formatInsightsPeriodLabel,
  getPeriodDateBuckets,
  getPeriodStartDate,
  resolvePeriodDays,
  type InsightsPeriodParam,
} from '@/lib/analytics/insights-period';

export type InsightsContentTab = 'all' | 'page' | 'posts' | 'photos' | 'videos';
export type InsightsNavSection = 'views' | 'engagement' | 'audience' | 'community';

function calcDelta(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function postMediaType(post: { visualMedia: { type: string }[] }): 'photo' | 'video' | 'text' {
  if (post.visualMedia.some((m) => m.type === 'VIDEO')) return 'video';
  if (post.visualMedia.some((m) => m.type === 'PHOTO')) return 'photo';
  return 'text';
}

function postPreviewMedia(post: { visualMedia: { type: string; fileName: string }[] }) {
  const photo = post.visualMedia.find((m) => m.type === 'PHOTO');
  const video = post.visualMedia.find((m) => m.type === 'VIDEO');
  return {
    image: photo ? fileNameToUrl(photo.fileName) : null,
    video: video ? fileNameToUrl(video.fileName) : null,
  };
}

function estimatePostViews(post: { _count: { postLikes: number; comments: number } }): number {
  return post._count.postLikes * 3 + post._count.comments * 5;
}

function buildDailyTrend(
  buckets: { date: string; label: string }[],
  records: { createdAt: Date }[],
): { date: string; label: string; count: number }[] {
  const byDate = new Map<string, number>();
  for (const record of records) {
    const date = record.createdAt.toISOString().slice(0, 10);
    byDate.set(date, (byDate.get(date) ?? 0) + 1);
  }
  return buckets.map((bucket) => ({
    ...bucket,
    count: byDate.get(bucket.date) ?? 0,
  }));
}

function sumTrendPoints(trend: { count: number }[]): number {
  return trend.reduce((sum, point) => sum + Math.max(0, point.count), 0);
}

function combineEngagementTrends(
  buckets: { date: string; label: string }[],
  likesTrend: { date: string; label: string; count: number }[],
  commentsTrend: { date: string; label: string; count: number }[],
  sharesTrend: { date: string; label: string; count: number }[],
): { date: string; label: string; count: number }[] {
  return buckets.map((bucket, index) => ({
    ...bucket,
    count:
      Math.max(0, likesTrend[index]?.count ?? 0) +
      Math.max(0, commentsTrend[index]?.count ?? 0) +
      Math.max(0, sharesTrend[index]?.count ?? 0),
  }));
}

export type BusinessPageInsightsData = {
  source: 'clickhouse' | 'postgres';
  periodDays: number;
  periodLabel: string;
  summary: {
    views: { value: number; delta: number };
    engagement: { value: number; delta: number };
    newFollowers: { value: number; delta: number };
  };
  viewsTrend: { date: string; label: string; count: number }[];
  engagementTrend: { date: string; label: string; count: number }[];
  followersTrend: { date: string; label: string; count: number }[];
  contentTypeBreakdown: { type: string; label: string; views: number; pct: number }[];
  audienceSplit: { followers: number; nonFollowers: number; followersPct: number };
  mostViewedPosts: {
    id: number;
    content: string | null;
    image: string | null;
    video: string | null;
    mediaType: 'photo' | 'video' | 'text';
    createdAt: string;
    views: number;
  }[];
  engagementBreakdown: {
    likes: number;
    comments: number;
    shares: number;
    messages: number;
  };
  engagementBreakdownTrends: {
    likes: { date: string; label: string; count: number }[];
    comments: { date: string; label: string; count: number }[];
    shares: { date: string; label: string; count: number }[];
  };
  pageId: string;
};

export async function getBusinessPageInsights(
  pageId: string,
  contentTab: InsightsContentTab = 'all',
  period: InsightsPeriodParam = DEFAULT_INSIGHTS_PERIOD,
): Promise<BusinessPageInsightsData | null> {
  const page = await prisma.businessPage.findUnique({
    where: { id: pageId },
    include: {
      posts: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: {
          visualMedia: { select: { type: true, fileName: true } },
          _count: { select: { postLikes: true, comments: true } },
        },
      },
      _count: { select: { follows: true } },
    },
  });

  if (!page) return null;

  const pagePostIds = await prisma.post.findMany({
    where: { businessPageId: pageId },
    select: { id: true },
  });

  const scope = buildBusinessPageAnalyticsScope(
    pageId,
    pagePostIds.map((post) => post.id),
  );
  const periodDays = resolvePeriodDays(period);
  const buckets = getPeriodDateBuckets(period);
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
  const periodStart = getPeriodStartDate(period);
  const previousPeriodStart = new Date(periodStart);
  previousPeriodStart.setDate(previousPeriodStart.getDate() - periodDays);

  let source: 'clickhouse' | 'postgres' = 'postgres';
  const viewsByDate = new Map<string, number>();
  const reachByPostId = new Map<string, number>();
  let currentViews = 0;
  let previousViews = 0;
  let followerViews = 0;
  let nonFollowerViews = 0;
  let messagesCount = 0;
  let currentFollows = 0;
  let previousFollows = 0;
  let previousPeriodEngagement = 0;
  let hasClickHouseEngagement = false;
  const likesByDate = new Map<string, number>();
  const commentsByDate = new Map<string, number>();
  const sharesByDate = new Map<string, number>();
  const followsByDate = new Map<string, number>();

  if (isClickHouseConfigured()) {
    const postViewWhere = clickHousePostViewWhereClause();
    const pageViewWhere = clickHousePageViewWhereClause();
    const postEngagementWhere = clickHousePostEngagementWhereClause();
    const pageFollowWhere = clickHousePageFollowWhereClause();
    const isPostsTab = contentTab === 'posts';
    const isPageTab = contentTab === 'page';
    const chParams = clickHousePageParams(scope, { periodDays });

    const dailyRows = isPostsTab
      ? await queryClickHouse<{ date: string; count: string }>(
          `
          SELECT event_date AS date, count() AS count
          FROM analytics.events
          WHERE ${postViewWhere}
            AND event_date >= today() - {periodDays:UInt16}
          GROUP BY event_date
          ORDER BY event_date
          `,
          clickHousePageParams(scope, { periodDays }),
        )
      : isPageTab
        ? await queryClickHouse<{ date: string; count: string }>(
            `
          SELECT event_date AS date, count() AS count
          FROM analytics.events
          WHERE ${pageViewWhere}
            AND event_date >= today() - {periodDays:UInt16}
          GROUP BY event_date
          ORDER BY event_date
          `,
            clickHousePageParams(scope, { periodDays }),
          )
        : await queryClickHouse<{ date: string; count: string }>(
            `
          SELECT event_date AS date, count() AS count
          FROM analytics.events
          WHERE (
            ${pageViewWhere}
            OR (${postViewWhere})
          )
          AND event_date >= today() - {periodDays:UInt16}
          GROUP BY event_date
          ORDER BY event_date
          `,
            clickHousePageParams(scope, { periodDays }),
          );

    const [viewsDeltaRow] = isPostsTab
      ? await queryClickHouse<{ current_week: string; previous_week: string }>(
          `
          SELECT
            countIf(event_date >= today() - 7) AS current_week,
            countIf(event_date >= today() - 14 AND event_date < today() - 7) AS previous_week
          FROM analytics.events
          WHERE ${postViewWhere}
            AND event_date >= today() - 28
          `,
          clickHousePageParams(scope),
        )
      : isPageTab
        ? await queryClickHouse<{ current_week: string; previous_week: string }>(
            `
          SELECT
            countIf(event_date >= today() - 7) AS current_week,
            countIf(event_date >= today() - 14 AND event_date < today() - 7) AS previous_week
          FROM analytics.events
          WHERE ${pageViewWhere}
            AND event_date >= today() - 28
          `,
            clickHousePageParams(scope),
          )
        : await queryClickHouse<{ current_week: string; previous_week: string }>(
            `
          SELECT
            countIf(event_date >= today() - 7) AS current_week,
            countIf(event_date >= today() - 14 AND event_date < today() - 7) AS previous_week
          FROM analytics.events
          WHERE (
            (event_name = {viewEvent:String} AND content_id = {pageId:String})
            OR (${postViewWhere})
          )
          AND event_date >= today() - 28
          `,
            clickHousePageParams(scope),
          );

    const postReachRows = await queryClickHouse<{ post_id: string; reach: string }>(
      `
      SELECT content_id AS post_id, count() AS reach
      FROM analytics.events
      WHERE ${postViewWhere}
        AND event_date >= today() - {periodDays:UInt16}
      GROUP BY content_id
      `,
      clickHousePageParams(scope, { periodDays }),
    );

    const [audienceRow] = isPostsTab
      ? await queryClickHouse<{ followers: string; non_followers: string }>(
          `
          SELECT
            countIf(JSONExtractString(properties, 'is_follower') = 'true') AS followers,
            countIf(JSONExtractString(properties, 'is_follower') != 'true') AS non_followers
          FROM analytics.events
          WHERE ${postViewWhere}
            AND event_date >= today() - {periodDays:UInt16}
          `,
          clickHousePageParams(scope, { periodDays }),
        )
      : isPageTab
        ? await queryClickHouse<{ followers: string; non_followers: string }>(
            `
          SELECT
            countIf(JSONExtractString(properties, 'is_follower') = 'true') AS followers,
            countIf(JSONExtractString(properties, 'is_follower') != 'true') AS non_followers
          FROM analytics.events
          WHERE ${pageViewWhere}
            AND event_date >= today() - {periodDays:UInt16}
          `,
            clickHousePageParams(scope, { periodDays }),
          )
        : await queryClickHouse<{ followers: string; non_followers: string }>(
            `
          SELECT
            countIf(JSONExtractString(properties, 'is_follower') = 'true') AS followers,
            countIf(JSONExtractString(properties, 'is_follower') != 'true') AS non_followers
          FROM analytics.events
          WHERE (
            (event_name = {viewEvent:String} AND content_id = {pageId:String})
            OR (${postViewWhere})
          )
            AND event_date >= today() - {periodDays:UInt16}
          `,
            clickHousePageParams(scope, { periodDays }),
          );

    const [followDeltaRow] = await queryClickHouse<{ current_week: string; previous_week: string }>(
      `
      SELECT
        countIf(event_name = {followAddedEvent:String} AND event_date >= today() - 7)
          - countIf(event_name = {followRemovedEvent:String} AND event_date >= today() - 7) AS current_week,
        countIf(event_name = {followAddedEvent:String} AND event_date >= today() - 14 AND event_date < today() - 7)
          - countIf(event_name = {followRemovedEvent:String} AND event_date >= today() - 14 AND event_date < today() - 7) AS previous_week
      FROM analytics.events
      WHERE ${pageFollowWhere}
      `,
      clickHousePageParams(scope),
    );

    const followTrendRows = await queryClickHouse<{ date: string; net: string }>(
      `
      SELECT
        event_date AS date,
        countIf(event_name = {followAddedEvent:String}) - countIf(event_name = {followRemovedEvent:String}) AS net
      FROM analytics.events
      WHERE ${pageFollowWhere}
        AND event_date >= today() - {periodDays:UInt16}
      GROUP BY event_date
      ORDER BY event_date
      `,
      chParams,
    );

    const [engagementBreakdownRow] = await queryClickHouse<{
      likes: string;
      comments: string;
      shares: string;
    }>(
      `
      SELECT
        countIf(event_name = {likeEvent:String}) - countIf(event_name = {likeRemovedEvent:String}) AS likes,
        countIf(event_name = {commentEvent:String}) AS comments,
        countIf(event_name = {shareEvent:String}) AS shares
      FROM analytics.events
      WHERE ${postEngagementWhere}
        AND event_date >= today() - {periodDays:UInt16}
      `,
      chParams,
    );

    const [engagementPeriodDeltaRow] = await queryClickHouse<{ current_period: string; previous_period: string }>(
      `
      SELECT
        countIf(event_name = {likeEvent:String} AND event_date >= today() - {periodDays:UInt16})
          + countIf(event_name = {commentEvent:String} AND event_date >= today() - {periodDays:UInt16})
          + countIf(event_name = {shareEvent:String} AND event_date >= today() - {periodDays:UInt16})
          - countIf(event_name = {likeRemovedEvent:String} AND event_date >= today() - {periodDays:UInt16}) AS current_period,
        countIf(event_name = {likeEvent:String} AND event_date >= today() - {periodDays2:UInt16} AND event_date < today() - {periodDays:UInt16})
          + countIf(event_name = {commentEvent:String} AND event_date >= today() - {periodDays2:UInt16} AND event_date < today() - {periodDays:UInt16})
          + countIf(event_name = {shareEvent:String} AND event_date >= today() - {periodDays2:UInt16} AND event_date < today() - {periodDays:UInt16})
          - countIf(event_name = {likeRemovedEvent:String} AND event_date >= today() - {periodDays2:UInt16} AND event_date < today() - {periodDays:UInt16}) AS previous_period
      FROM analytics.events
      WHERE event_name IN ({likeEvent:String}, {likeRemovedEvent:String}, {commentEvent:String}, {shareEvent:String})
        AND ${postEngagementWhere}
        AND event_date >= today() - {periodDays2:UInt16}
      `,
      clickHousePageParams(scope, { periodDays, periodDays2: periodDays * 2 }),
    );

    const engagementBreakdownTrendRows = await queryClickHouse<{
      date: string;
      likes: string;
      comments: string;
      shares: string;
    }>(
      `
      SELECT
        event_date AS date,
        countIf(event_name = {likeEvent:String}) - countIf(event_name = {likeRemovedEvent:String}) AS likes,
        countIf(event_name = {commentEvent:String}) AS comments,
        countIf(event_name = {shareEvent:String}) AS shares
      FROM analytics.events
      WHERE event_name IN ({likeEvent:String}, {likeRemovedEvent:String}, {commentEvent:String}, {shareEvent:String})
        AND ${postEngagementWhere}
        AND event_date >= today() - {periodDays:UInt16}
      GROUP BY event_date
      ORDER BY event_date
      `,
      chParams,
    );

    const [messageRow] = await queryClickHouse<{ count: string }>(
      `
      SELECT count() AS count
      FROM analytics.events
      WHERE event_name = {messageEvent:String}
        AND content_id = {pageId:String}
        AND event_date >= today() - {periodDays:UInt16}
      `,
      { messageEvent: EVENTS.BUSINESS_PAGE_MESSAGE_SENT, pageId, periodDays },
    );

    if (dailyRows.length > 0 || postReachRows.length > 0) {
      source = 'clickhouse';
    }

    for (const row of dailyRows) {
      viewsByDate.set(row.date, Number(row.count ?? 0));
    }

    if (viewsDeltaRow) {
      currentViews = Number(viewsDeltaRow.current_week ?? 0);
      previousViews = Number(viewsDeltaRow.previous_week ?? 0);
    }

    for (const row of postReachRows) {
      if (isPostOwnedByPage(row.post_id, scope)) {
        reachByPostId.set(row.post_id, Number(row.reach ?? 0));
      }
    }

    if (audienceRow) {
      followerViews = Number(audienceRow.followers ?? 0);
      nonFollowerViews = Number(audienceRow.non_followers ?? 0);
    }

    if (followDeltaRow) {
      currentFollows = Number(followDeltaRow.current_week ?? 0);
      previousFollows = Number(followDeltaRow.previous_week ?? 0);
    }

    for (const row of followTrendRows) {
      followsByDate.set(row.date, Number(row.net ?? 0));
    }

    if (engagementPeriodDeltaRow) {
      previousPeriodEngagement = Number(engagementPeriodDeltaRow.previous_period ?? 0);
    }

    for (const row of engagementBreakdownTrendRows) {
      likesByDate.set(row.date, Number(row.likes ?? 0));
      commentsByDate.set(row.date, Number(row.comments ?? 0));
      sharesByDate.set(row.date, Number(row.shares ?? 0));
    }

    hasClickHouseEngagement =
      likesByDate.size > 0 || commentsByDate.size > 0 || sharesByDate.size > 0;

    messagesCount = Number(messageRow?.count ?? 0);
  }

  // Postgres fallback for follows when ClickHouse has no follow data
  if (followsByDate.size === 0 && currentFollows === 0 && previousFollows === 0) {
    const followsRecent = await prisma.businessPageFollow.findMany({
      where: { pageId, createdAt: { gte: twoWeeksAgo } },
      select: { createdAt: true },
    });
    currentFollows = followsRecent.filter((f) => f.createdAt >= weekAgo).length;
    previousFollows = followsRecent.filter((f) => f.createdAt >= twoWeeksAgo && f.createdAt < weekAgo).length;
  }

  if (followerViews === 0 && nonFollowerViews === 0) {
    const totalViewCount = [...viewsByDate.values()].reduce((a, b) => a + b, 0);
    if (totalViewCount > 0) {
      followerViews = Math.min(page._count.follows * 2, Math.round(totalViewCount * 0.15));
      nonFollowerViews = Math.max(0, totalViewCount - followerViews);
    }
  }

  for (const post of page.posts) {
    const postId = String(post.id);
    if (!reachByPostId.has(postId)) {
      // No ClickHouse views yet — show 0, not a fake estimate
      reachByPostId.set(postId, source === 'clickhouse' ? 0 : estimatePostViews(post));
    }
  }

  const filteredPosts =
    contentTab === 'page'
      ? []
      : page.posts.filter((post) => {
          const type = postMediaType(post);
          if (contentTab === 'all' || contentTab === 'posts') return true;
          if (contentTab === 'photos') return type === 'photo';
          if (contentTab === 'videos') return type === 'video';
          return true;
        });

  const viewsTrend = buckets.map((b) => ({
    ...b,
    count: viewsByDate.get(b.date) ?? 0,
  }));

  const [postLikes, postComments, previousPostLikes, previousPostComments, followRecords] =
    await Promise.all([
    prisma.postLike.findMany({
      where: {
        post: { businessPageId: pageId },
        createdAt: { gte: periodStart },
      },
      select: { createdAt: true },
    }),
    prisma.comment.findMany({
      where: {
        post: { businessPageId: pageId },
        createdAt: { gte: periodStart },
      },
      select: { createdAt: true },
    }),
    prisma.postLike.findMany({
      where: {
        post: { businessPageId: pageId },
        createdAt: { gte: previousPeriodStart, lt: periodStart },
      },
      select: { createdAt: true },
    }),
    prisma.comment.findMany({
      where: {
        post: { businessPageId: pageId },
        createdAt: { gte: previousPeriodStart, lt: periodStart },
      },
      select: { createdAt: true },
    }),
    prisma.businessPageFollow.findMany({
      where: { pageId, createdAt: { gte: periodStart } },
      select: { createdAt: true },
    }),
  ]);

  const likesTrend = hasClickHouseEngagement
    ? buckets.map((b) => ({ ...b, count: likesByDate.get(b.date) ?? 0 }))
    : buildDailyTrend(buckets, postLikes);

  const commentsTrend = hasClickHouseEngagement
    ? buckets.map((b) => ({ ...b, count: commentsByDate.get(b.date) ?? 0 }))
    : buildDailyTrend(buckets, postComments);

  const sharesTrend = hasClickHouseEngagement
    ? buckets.map((b) => ({ ...b, count: sharesByDate.get(b.date) ?? 0 }))
    : buckets.map((b) => ({ ...b, count: 0 }));

  const engagementTrend = combineEngagementTrends(buckets, likesTrend, commentsTrend, sharesTrend);

  const followersTrend =
    followsByDate.size > 0
      ? buckets.map((b) => ({ ...b, count: followsByDate.get(b.date) ?? 0 }))
      : buildDailyTrend(buckets, followRecords);

  const totalViews = viewsTrend.reduce((s, d) => s + d.count, 0);

  const totalLikes = sumTrendPoints(likesTrend);
  const totalComments = sumTrendPoints(commentsTrend);
  const totalShares = sumTrendPoints(sharesTrend);
  const engagementTotal = sumTrendPoints(engagementTrend);
  const previousEngagementTotal = hasClickHouseEngagement
    ? previousPeriodEngagement
    : previousPostLikes.length + previousPostComments.length;
  const engagementDelta = calcDelta(engagementTotal, previousEngagementTotal);

  const breakdownMap = { photo: 0, video: 0, text: 0 };
  for (const post of page.posts) {
    const type = postMediaType(post);
    breakdownMap[type] += reachByPostId.get(String(post.id)) ?? 0;
  }
  const postViewsTotal = breakdownMap.photo + breakdownMap.video + breakdownMap.text;
  const pageProfileViews =
    contentTab === 'page' ? totalViews : contentTab === 'all' ? Math.max(0, totalViews - postViewsTotal) : 0;

  const contentTypeBreakdown =
    contentTab === 'page'
      ? [{ type: 'page', label: 'Page profile', views: pageProfileViews, pct: pageProfileViews > 0 ? 100 : 0 }]
      : contentTab === 'posts'
        ? [
            { type: 'photo', label: 'Photos', views: breakdownMap.photo },
            { type: 'video', label: 'Videos', views: breakdownMap.video },
            { type: 'text', label: 'Posts', views: breakdownMap.text },
          ].map((item) => {
            const breakdownTotal = postViewsTotal || 1;
            return { ...item, pct: Math.round((item.views / breakdownTotal) * 100) };
          })
        : [
            ...(pageProfileViews > 0
              ? [{ type: 'page', label: 'Page profile', views: pageProfileViews }]
              : []),
            { type: 'photo', label: 'Photos', views: breakdownMap.photo },
            { type: 'video', label: 'Videos', views: breakdownMap.video },
            { type: 'text', label: 'Posts', views: breakdownMap.text },
          ].map((item) => {
            const breakdownTotal = pageProfileViews + postViewsTotal || 1;
            return { ...item, pct: Math.round((item.views / breakdownTotal) * 100) };
          });

  const audienceTotal = followerViews + nonFollowerViews || 1;

  const mostViewedPosts = filteredPosts
    .map((post) => {
      const preview = postPreviewMedia(post);
      return {
        id: post.id,
        content: post.content,
        image: preview.image,
        video: preview.video,
        mediaType: postMediaType(post),
        createdAt: post.createdAt.toISOString(),
        views: reachByPostId.get(String(post.id)) ?? 0,
      };
    })
    .sort((a, b) => b.views - a.views)
    .slice(0, 6);

  // Pending / rejected pages are not public — organic view metrics stay at zero
  const organicViewsAllowed = page.status === 'APPROVED';
  const resolvedViewsTrend = organicViewsAllowed
    ? viewsTrend
    : buckets.map((b) => ({ ...b, count: 0 }));
  const resolvedTotalViews = organicViewsAllowed ? totalViews : 0;
  const resolvedContentTypeBreakdown = organicViewsAllowed
    ? contentTypeBreakdown
    : contentTab === 'page'
      ? [{ type: 'page', label: 'Page profile', views: 0, pct: 0 }]
      : [
          { type: 'photo', label: 'Photos', views: 0, pct: 0 },
          { type: 'video', label: 'Videos', views: 0, pct: 0 },
          { type: 'text', label: 'Posts', views: 0, pct: 0 },
        ];
  const resolvedAudienceSplit = organicViewsAllowed
    ? {
        followers: followerViews,
        nonFollowers: nonFollowerViews,
        followersPct: Math.round((followerViews / audienceTotal) * 100),
      }
    : { followers: 0, nonFollowers: 0, followersPct: 0 };

  const chartTrend = <T extends { date: string; label: string; count: number }>(trend: T[]) =>
    aggregateDailyTrendForPeriod(trend, period);

  return {
    source,
    pageId,
    periodDays,
    periodLabel: formatInsightsPeriodLabel(period),
    summary: {
      views: {
        value: resolvedTotalViews,
        delta: organicViewsAllowed ? calcDelta(currentViews, previousViews) : 0,
      },
      engagement: {
        value: engagementTotal,
        delta: engagementDelta,
      },
      newFollowers: { value: currentFollows, delta: calcDelta(currentFollows, previousFollows) },
    },
    viewsTrend: chartTrend(resolvedViewsTrend),
    engagementTrend: chartTrend(engagementTrend),
    followersTrend: chartTrend(followersTrend),
    contentTypeBreakdown: resolvedContentTypeBreakdown,
    audienceSplit: resolvedAudienceSplit,
    mostViewedPosts: organicViewsAllowed
      ? mostViewedPosts
      : mostViewedPosts.map((post) => ({ ...post, views: 0 })),
    engagementBreakdown: {
      likes: totalLikes,
      comments: totalComments,
      shares: totalShares,
      messages: messagesCount,
    },
    engagementBreakdownTrends: {
      likes: chartTrend(likesTrend),
      comments: chartTrend(commentsTrend),
      shares: chartTrend(sharesTrend),
    },
  };
}
