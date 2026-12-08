import { CONTENT_SOURCE, EVENTS } from '@/lib/analytics-events';

export type BusinessPageAnalyticsScope = {
  pageId: string;
  pagePath: string;
  pagePostIds: string[];
};

export function buildBusinessPageAnalyticsScope(
  pageId: string,
  postIds: number[],
): BusinessPageAnalyticsScope {
  return {
    pageId,
    pagePath: `/pages/${pageId}`,
    pagePostIds: postIds.map(String),
  };
}

/** Params shared by ClickHouse queries scoped to one business page. */
export function clickHousePageParams(scope: BusinessPageAnalyticsScope, extra: Record<string, unknown> = {}) {
  return {
    pageId: scope.pageId,
    pagePath: scope.pagePath,
    pagePostIds: scope.pagePostIds,
    businessPageSource: CONTENT_SOURCE.BUSINESS_PAGE,
    postViewEvent: EVENTS.BUSINESS_PAGE_POST_VIEWED,
    viewEvent: EVENTS.BUSINESS_PAGE_VIEWED,
    likeEvent: EVENTS.LIKE_ADDED,
    likeRemovedEvent: EVENTS.LIKE_REMOVED,
    commentEvent: EVENTS.COMMENT_SUBMITTED,
    shareEvent: EVENTS.SHARE_INITIATED,
    followAddedEvent: EVENTS.BUSINESS_PAGE_FOLLOW_ADDED,
    followRemovedEvent: EVENTS.BUSINESS_PAGE_FOLLOW_REMOVED,
    messageEvent: EVENTS.BUSINESS_PAGE_MESSAGE_SENT,
    ...extra,
  };
}

/**
 * Post views belonging to this page only.
 * Requires properties.page_id match AND content_id in that page's post list.
 */
export function clickHousePostViewWhereClause(): string {
  return `
    event_name = {postViewEvent:String}
    AND JSONExtractString(properties, 'page_id') = {pageId:String}
    AND length({pagePostIds:Array(String)}) > 0
    AND has({pagePostIds:Array(String)}, content_id)
  `;
}

/** Page profile views for this business page (dedicated event only — not generic PageViewed). */
export function clickHousePageViewWhereClause(): string {
  return `
    event_name = {viewEvent:String}
    AND content_id = {pageId:String}
  `;
}

/**
 * Likes, comments, and shares on this page's posts.
 * Matches events tagged with page_id or content_source=business_page.
 */
export function clickHousePostEngagementWhereClause(): string {
  return `
    (
      JSONExtractString(properties, 'page_id') = {pageId:String}
      OR JSONExtractString(properties, 'content_source') = {businessPageSource:String}
    )
    AND length({pagePostIds:Array(String)}) > 0
    AND has({pagePostIds:Array(String)}, content_id)
  `;
}

/** Page follow / unfollow events scoped to this business page. */
export function clickHousePageFollowWhereClause(): string {
  return `
    event_name IN ({followAddedEvent:String}, {followRemovedEvent:String})
    AND content_id = {pageId:String}
  `;
}

export function isPostOwnedByPage(postId: string, scope: BusinessPageAnalyticsScope): boolean {
  return scope.pagePostIds.includes(postId);
}
