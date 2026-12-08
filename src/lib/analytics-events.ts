/**
 * analytics-events.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * SINGLE SOURCE OF TRUTH for analytics.
 *
 * Contains (in order):
 *  1. ENUMS       — no magic strings anywhere in the codebase
 *  2. EVENTS      — every event name as a constant
 *  3. THRESHOLDS  — business rules (skip = <3s, abandon = 3–30s, etc.)
 *  4. PROPERTIES  — typed property shapes per event
 *  5. SCHEMA      — Zod schema (one place, used by both client tracker + API route)
 *
 * Rules:
 *  - Import CONTENT_SOURCE.HOMEPAGE_FEED, never 'homepage_feed'
 *  - Import EVENTS.LIKE_ADDED, never 'LikeAdded'
 *  - Import THRESHOLDS.VIDEO_SKIP_SEC, never the number 3
 *  - All Zod validation lives here — route.ts and tracker both import from here
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { VideoCategory } from '@prisma/client';
import { z } from 'zod';

// ─────────────────────────────────────────────────────────────────────────────
// 1. ENUMS
//    No magic strings anywhere. Every string value lives here.
// ─────────────────────────────────────────────────────────────────────────────

/** Where the user found the content. Required on all video + engagement events. */
export const CONTENT_SOURCE = {
  HOMEPAGE_FEED: 'homepage_feed', // algorithm-driven home feed
  CHANNEL_PAGE: 'channel_page', // browsing a specific channel
  SEARCH_RESULTS: 'search_results', // came from a search query
  VIDEOS_PAGE: 'videos_page', // browsing videos page
  RELATED_VIDEOS: 'related_videos', // recommended sidebar / up next
  PLAYLIST: 'playlist', // watching through a playlist
  PROFILE_PAGE: 'profile_page', // from a user/creator profile
  BUSINESS_PAGE: 'business_page', // business page profile or dashboard context
  PAGES_DISCOVER: 'pages_discover', // business pages discover listing
  DISCOVER_PAGE: 'discover_page', // short-form Discover feed and viewer
  NOTIFICATION: 'notification', // clicked a push/in-app notification
  DIRECT_LINK: 'direct_link', // direct URL or unknown
} as const;
export type ContentSource = (typeof CONTENT_SOURCE)[keyof typeof CONTENT_SOURCE];

/** What type of content is being interacted with. */
export const CONTENT_TYPE = {
  VIDEO: 'video',
  POST: 'post',
  COMMENT: 'comment',
  CHANNEL: 'channel',
  BUSINESS_PAGE: 'business_page',
} as const;
export type ContentType = (typeof CONTENT_TYPE)[keyof typeof CONTENT_TYPE];

/** Content categories. Matches the Channel model's ChannelCategory enum. */

export { VideoCategory as ContentCategory } from '@prisma/client';

/** Device types. */
export const DEVICE_TYPE = {
  MOBILE: 'mobile',
  TABLET: 'tablet',
  DESKTOP: 'desktop',
} as const;
export type DeviceType = (typeof DEVICE_TYPE)[keyof typeof DEVICE_TYPE];

/** Platforms. */
export const PLATFORM = {
  WEB: 'web',
  IOS: 'ios',
  ANDROID: 'android',
} as const;
export type Platform = (typeof PLATFORM)[keyof typeof PLATFORM];

/** Ad formats. */
export const AD_FORMAT = {
  PREROLL: 'preroll',
  MIDROLL: 'midroll',
  BANNER: 'banner',
  SPONSORED: 'sponsored',
} as const;
export type AdFormat = (typeof AD_FORMAT)[keyof typeof AD_FORMAT];

/** Share methods. */
export const SHARE_METHOD = {
  COPY_LINK: 'copy_link',
  NATIVE_SHARE: 'native_share',
  WHATSAPP: 'whatsapp',
  TWITTER: 'twitter',
  FACEBOOK: 'facebook',
  OTHER: 'other',
} as const;
export type ShareMethod = (typeof SHARE_METHOD)[keyof typeof SHARE_METHOD];

/** Signup/signin methods. */
export const AUTH_METHOD = {
  EMAIL: 'email',
  GOOGLE: 'google',
  APPLE: 'apple',
} as const;
export type AuthMethod = (typeof AUTH_METHOD)[keyof typeof AUTH_METHOD];

/** Where an external link was clicked from. */
export const LINK_CONTEXT = {
  AD_CTA: 'ad_cta',
  VIDEO_DESCRIPTION: 'video_description',
  PROFILE: 'profile',
  OTHER: 'other',
} as const;
export type LinkContext = (typeof LINK_CONTEXT)[keyof typeof LINK_CONTEXT];

/** Video progress milestones. */
export const VIDEO_MILESTONE = {
  P25: 25,
  P50: 50,
  P75: 75,
  P100: 100,
} as const;
export type VideoMilestone = (typeof VIDEO_MILESTONE)[keyof typeof VIDEO_MILESTONE];

/** Ad progress milestones (50% = viewable threshold per spec). */
export const AD_MILESTONE = {
  P25: 25,
  P50: 50, // ← viewable threshold
  P75: 75,
} as const;
export type AdMilestone = (typeof AD_MILESTONE)[keyof typeof AD_MILESTONE];

// ─────────────────────────────────────────────────────────────────────────────
// 2. EVENTS
//    Every event name. PascalCase, Object→PastTenseVerb pattern.
// ─────────────────────────────────────────────────────────────────────────────

export const EVENTS = {
  // Session — avg duration, frequency, time-between-sessions, churn signal
  SESSION_STARTED: 'SessionStarted',
  SESSION_HEARTBEAT: 'SessionHeartbeat',
  SESSION_ENDED: 'SessionEnded',
  SESSION_CRASH_RECORDED: 'SessionCrashRecorded',

  // Page — drop-off, user flow through app
  PAGE_VIEWED: 'PageViewed',
  PAGE_LOAD_LCP: 'PageLoadLCP',

  // Business pages — owner dashboard metrics (ClickHouse)
  BUSINESS_PAGE_VIEWED: 'BusinessPageViewed',
  BUSINESS_PAGE_FOLLOW_ADDED: 'BusinessPageFollowAdded',
  BUSINESS_PAGE_FOLLOW_REMOVED: 'BusinessPageFollowRemoved',
  BUSINESS_PAGE_POST_VIEWED: 'BusinessPagePostViewed',
  BUSINESS_PAGE_MESSAGE_SENT: 'BusinessPageMessageSent',

  // Video — watch completion, attention quality, TTFMA, category affinity
  VIDEO_PLAY_STARTED: 'VideoPlayStarted',
  VIDEO_PLAYBACK_STARTED: 'VideoPlaybackStarted',
  VIDEO_PLAYBACK_COMPLETED: 'VideoPlaybackCompleted',
  VIDEO_FIRST_FRAME_RENDERED: 'VideoFirstFrameRendered',
  VIDEO_PLAYBACK_QUALITY_SAMPLE: 'VideoPlaybackQualitySample',
  QUALIFIED_VIEW: 'QualifiedView',
  CONTENT_EXPOSED: 'ContentExposed',
  NEGATIVE_FEEDBACK: 'NegativeFeedback',
  QUALIFIED_WATCH_TIME: 'QualifiedWatchTime',
  QUALIFIED_NON_FOLLOWER_VIEW: 'QualifiedNonFollowerView',
  VIDEO_PLAY_PAUSED: 'VideoPlayPaused',
  VIDEO_PLAY_RESUMED: 'VideoPlayResumed',
  VIDEO_PROGRESS_REACHED: 'VideoProgressReached', // milestone in properties
  VIDEO_SKIPPED: 'VideoSkipped', // explicit seek/skip or super short view
  VIDEO_BOUNCED: 'VideoBounced', // watched less than THRESHOLDS.VIDEO_BOUNCE_SEC
  VIDEO_ABANDONED: 'VideoAbandoned', // watched between VIDEO_BOUNCE_SEC and VIDEO_ABANDON_SEC
  VIDEO_SEEK_REWOUND: 'VideoSeekRewound',
  VIDEO_REWATCHED: 'VideoRewatched',
  VIDEO_FULLSCREEN_TOGGLED: 'VideoFullscreenToggled',
  VIDEO_VOLUME_CHANGED: 'VideoVolumeChanged',
  FEED_VIDEO_BATCH_EVALUATED: 'FeedVideoBatchEvaluated',

  // Engagement — interaction density, TTFMA, consumption style, onboarding
  LIKE_ADDED: 'LikeAdded',
  LIKE_REMOVED: 'LikeRemoved',
  COMMENT_SUBMITTED: 'CommentSubmitted',
  FOLLOW_ADDED: 'FollowAdded',
  FOLLOW_REMOVED: 'FollowRemoved',
  FRIEND_REQUEST_SENT: 'FriendRequestSent',
  FRIEND_REQUEST_CANCELLED: 'FriendRequestCancelled',
  FRIEND_REQUEST_ACCEPTED: 'FriendRequestAccepted',
  FRIEND_REQUEST_DECLINED: 'FriendRequestDeclined',
  UNFRIENDED: 'Unfriended',
  SHARE_INITIATED: 'ShareInitiated',
  VIDEO_SAVED: 'VideoSaved',
  MEANINGFUL_ACTION_CONFIRMED: 'MeaningfulActionConfirmed',
  NOTIFICATION_OPENED: 'NotificationOpened',
  SUBSCRIPTION_ADDED: 'SubscriptionAdded',
  SUBSCRIPTION_REMOVED: 'SubscriptionRemoved',

  // Navigation — search funnel, discovery rate, conversion proxy
  SEARCH_PERFORMED: 'SearchPerformed',
  SEARCH_RESULT_IMPRESSION: 'SearchResultImpression',
  SEARCH_RESULT_CLICKED: 'SearchResultClicked',
  SEARCH_RESULT_CONSUMED: 'SearchResultConsumed',
  PROFILE_VIEWED: 'ProfileViewed',
  EXTERNAL_LINK_CLICKED: 'ExternalLinkClicked',

  // Ads — viewability, skip rate, frequency fatigue, ad load impact, conversion
  AD_IMPRESSION: 'AdImpression',
  AD_PROGRESS_REACHED: 'AdProgressReached', // milestone in properties
  AD_COMPLETED: 'AdCompleted',
  AD_SKIPPED: 'AdSkipped',
  AD_CLICKED: 'AdClicked',

  // Account lifecycle — cohort analysis, resurrection rate, onboarding funnel
  ACCOUNT_SIGNED_UP: 'AccountSignedUp',
  ACCOUNT_SIGNED_IN: 'AccountSignedIn',
  ACCOUNT_SIGNED_OUT: 'AccountSignedOut',
  ACCOUNT_DELETED: 'AccountDeleted',

  // Lifecycle milestones — onboarding funnel, activation, churn detection
  ONBOARDING_STARTED: 'OnboardingStarted',
  ONBOARDING_COMPLETED: 'OnboardingCompleted',
  PROFILE_COMPLETED: 'ProfileCompleted',
  FIRST_POST: 'FirstPost',
  FIRST_VIDEO: 'FirstVideo',
  FIRST_COMMENT: 'FirstComment',
  FIRST_FOLLOW: 'FirstFollow',
  FIRST_FRIEND_REQUEST: 'FirstFriendRequest',
  FIRST_LIKE: 'FirstLike',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

// ─────────────────────────────────────────────────────────────────────────────
// 3. THRESHOLDS
//    All business rules in one place. If a rule changes, change it here only.
//    When writing ClickHouse queries, reference the comments here.
// ─────────────────────────────────────────────────────────────────────────────

export const THRESHOLDS = {
  // ── Video ──────────────────────────────────────────────────────────────────
  /** Active playback while at least half the video is in the visible viewport. */
  QUALIFIED_VIEW_MS: 3000,
  QUALIFIED_VIEW_VIEWPORT_RATIO: 0.5,
  /** Continuous visible time at >=50% viewport before content reach is recorded. */
  UNIQUE_REACH_VISIBLE_MS: 1000,
  UNIQUE_REACH_VIEWPORT_RATIO: 0.5,
  /** Watched < this → VideoSkipped. Drives skip_rate metric for fast explicit skip actions.
   *  Query: COUNT(VideoSkipped) / COUNT(VideoPlayStarted) per content_source */
  VIDEO_SKIP_SEC: 3,

  /** Watched < this → VideoBounced. Signals immediate drop-off / poor first impression.
   *  Query: COUNT(VideoBounced) / COUNT(VideoPlayStarted) */
  VIDEO_BOUNCE_SEC: 5,

  /** Watched between VIDEO_BOUNCE_SEC and this → VideoAbandoned. Content failed to hook after initial exposure.
   *  Query: COUNT(VideoAbandoned) / COUNT(VideoPlayStarted) */
  VIDEO_ABANDON_SEC: 30,

  /** TTFMA: first engagement within this many seconds = healthy onboarding.
   *  Query: MIN(engagement_event.timestamp) - SessionStarted.timestamp < this */
  TTFMA_TARGET_SEC: 60,

  /** Content abandonment: view shorter than this with 0 interactions.
   *  Query: WHERE watched_sec < this AND interaction_count = 0 */
  CONTENT_ABANDON_SEC: 20,

  // ── Session ────────────────────────────────────────────────────────────────
  /** Session ends after this many minutes of inactivity.
   *  Used server-side to close open sessions. */
  SESSION_INACTIVITY_MIN: 30,

  /** At-risk signal: no session within this many hours.
   *  Query: WHERE hours_since_last_session > this */
  CHURN_RISK_HOURS: 72,

  /** Churned: no session within this many days.
   *  Query: WHERE days_since_last_session > this */
  CHURN_DAYS: 30,

  /** Resurrection: user returns after being churned (inactive > CHURN_DAYS).
   *  Check: AccountSignedIn.days_since_last_active > CHURN_DAYS */
  RESURRECTION_DAYS: 30,

  // ── Ads ────────────────────────────────────────────────────────────────────
  /** Ad viewable when watched at least this % of duration.
   *  Query: WHERE ad_watch_percent >= this → viewable impression
   *  Corresponds to AD_MILESTONE.P50 */
  AD_VIEWABLE_PERCENT: 50,

  /** Ad skip rate "good" threshold.
   *  Query: COUNT(AdSkipped) / COUNT(skippable AdImpressions) */
  AD_SKIP_RATE_GOOD: 70, // < 70% = good
  AD_SKIP_RATE_POOR: 85, // > 85% = poor

  /** Audience segment match thresholds.
   *  Query: viewers_in_target / total_viewers */
  AD_SEGMENT_MATCH_GOOD: 70, // >= 70%
  AD_SEGMENT_MATCH_POOR: 40, // < 40%

  // ── Content diversity ──────────────────────────────────────────────────────
  /** Herfindahl index: 1 - SUM(category_share²).
   *  Low = filter bubble risk. */
  DIVERSITY_BUBBLE_RISK: 0.3,
  DIVERSITY_HEALTHY_MIN: 0.5,
  DIVERSITY_HEALTHY_MAX: 0.8,

  // ── Discovery ─────────────────────────────────────────────────────────────
  /** % of views from unfollowed creators. Target range.
   *  Query: WHERE is_creator_followed = false */
  DISCOVERY_RATE_MIN: 30,
  DISCOVERY_RATE_MAX: 50,

  // ── Retention cohorts ─────────────────────────────────────────────────────
  /** Cohort windows in hours from signup.
   *  Query: session ON specific day (not cumulative).
   *  Day-1: 24–48h, Day-7: 168–192h, Day-30: 720–744h */
  COHORT_D1_MIN_HOURS: 24,
  COHORT_D1_MAX_HOURS: 48,
  COHORT_D7_MIN_HOURS: 168,
  COHORT_D7_MAX_HOURS: 192,
  COHORT_D30_MIN_HOURS: 720,
  COHORT_D30_MAX_HOURS: 744,

  // ── Onboarding ────────────────────────────────────────────────────────────
  /** Step 1: must watch this % on first video.
   *  Query: VideoProgressReached WHERE milestone >= this AND is_first_video */
  ONBOARDING_WATCH_PERCENT: 50,

  /** Onboarding must complete within this many days of signup. */
  ONBOARDING_WINDOW_DAYS: 7,

  // ── Ad attribution windows ─────────────────────────────────────────────────
  /** View attribution: conversion within this many days of ad view. */
  AD_VIEW_ATTRIBUTION_DAYS: 7,
  /** Click attribution: conversion within this many days of ad click. */
  AD_CLICK_ATTRIBUTION_DAYS: 30,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// 4. PROPERTIES
//    Typed shape of each event's `properties` field.
//    Use `satisfies` at callsites for type checking without widening.
// ─────────────────────────────────────────────────────────────────────────────

// Shared base — included in all video events
interface VideoBase {
  video_duration_sec: number;
  watched_sec: number;
  watch_duration_sec: number;
  watch_percent: number; // 0–100
  completion_percent: number; // 0–100
  content_source: ContentSource;
  content_category?: VideoCategory;
  is_creator_followed: boolean; // for discovery rate
  video_title?: string; // title of the video
  creator_name?: string; // display name of the video creator (channel or user)
}

// Shared base — included in all engagement events
interface EngagementBase {
  /** Links a successful social action to a recent feed post exposure. */
  exposure_id?: string;
  object_type: ContentType;
  object_id: string;
  content_source: ContentSource;
  creator_id?: string | null;
  /** Set on business-page post interactions for ClickHouse page scoping. */
  page_id?: string;
  business_page_id?: string;
}

export const SessionStartedSchema = z.object({
  time_of_day_bucket: z.enum(['morning', 'afternoon', 'evening', 'night']),
  days_since_signup: z.number().int().nullable(),
  days_since_last_session: z.number().int().nullable(),
  is_first_session: z.boolean(),
  session_number_lifetime: z.number().int(),
});
export type SessionStartedProps = z.infer<typeof SessionStartedSchema>;

export const SessionEndedSchema = z.object({
  duration_sec: z.number(),
  active_duration_sec: z.number(),
  pause_count: z.number().int(),
  time_to_first_action_sec: z.number().nullable(),
  content_count_seen: z.number().int(),
  content_count_engaged: z.number().int(),
  engagement_rate: z.number().min(0).max(1),
  exit_type: z.enum(['tab_closed', 'inactivity_timeout', 'navigation_away']),
});
export type SessionEndedProps = z.infer<typeof SessionEndedSchema>;

export const SessionHeartbeatSchema = z.object({});

export interface PageViewedProps {
  page_name: string;
  page_path: string;
  referrer_page?: string;
  acquisition_source?: string;
  acquisition_campaign?: string;
  business_page_id?: string;
  ip?: string;
}

export interface PageLoadLCPProps {
  metric_id: string;
  lcp_ms: number;
  surface: 'social' | 'admin';
  navigation_type: string;
  metric_version: 1;
}

export interface BusinessPageViewedProps {
  page_id: string;
  page_name: string;
  page_path: string;
  page_status: string;
  is_follower?: string;
  content_source: typeof CONTENT_SOURCE.BUSINESS_PAGE;
  object_type: typeof CONTENT_TYPE.BUSINESS_PAGE;
}

export interface BusinessPageFollowProps {
  page_id: string;
  page_name: string;
  followed_from: ContentSource;
  object_type: typeof CONTENT_TYPE.BUSINESS_PAGE;
}

export interface BusinessPagePostViewedProps {
  page_id: string;
  business_page_id: string;
  post_id: string;
  media_type?: 'photo' | 'video' | 'text';
  is_follower?: string;
  object_type: typeof CONTENT_TYPE.POST;
  content_source: ContentSource;
}

export interface VideoPlayStartedProps extends VideoBase {
  /** Present when a feed play is attributable to one eligible video impression. */
  exposure_id?: string;
}
export interface VideoFirstFrameRenderedProps {
  playback_id: string;
  startup_ms: number;
  content_source: ContentSource;
  timing_start: 'play_event';
  metric_version: 1;
}
export interface VideoPlaybackQualitySampleProps {
  playback_id: string;
  playback_ms: number;
  rebuffer_ms: number;
  snapshot_seq: number;
  content_source: ContentSource;
  metric_version: 1;
}
export interface QualifiedViewProps {
  playback_id: string;
  /** Present when this playback follows an eligible video impression. */
  exposure_id?: string;
  active_watch_ms: number;
  required_watch_ms: number;
  min_viewport_ratio: number;
  content_source: ContentSource;
  metric_version: 1;
}
export interface NegativeFeedbackProps {
  exposure_id: string;
  action: 'hide' | 'report';
  object_type: typeof CONTENT_TYPE.POST;
  content_source: typeof CONTENT_SOURCE.HOMEPAGE_FEED;
  metric_version: 1;
}

export interface ContentExposedProps {
  exposure_id?: string;
  object_type: typeof CONTENT_TYPE.POST | typeof CONTENT_TYPE.VIDEO;
  content_source: ContentSource;
  visible_ms: number;
  min_viewport_ratio: number;
  metric_version: 1;
}
/** Cumulative active watch time for one playback, including its first qualifying 3 seconds. */
export type QualifiedWatchTimeProps = QualifiedViewProps;
export interface VideoPlayPausedProps extends VideoBase {}
export interface VideoPlayResumedProps extends VideoBase {
  pause_duration_sec?: number;
}
export interface VideoProgressReachedProps extends VideoBase {
  milestone: VideoMilestone;
}
export interface VideoBouncedProps extends VideoBase {}
export interface VideoSkippedProps {
  from_time_sec: number;
  to_time_sec: number;
  skipped_sec: number;
  watched_sec: number;
  watch_duration_sec: number;
  watch_percent: number;
  completion_percent: number;
  video_duration_sec: number;
  content_source: ContentSource;
  content_category?: VideoCategory;
  video_title?: string;
  creator_name?: string;
}

export interface VideoRewatchedProps extends VideoBase {
  rewatch_count?: number;
  rewatched_sec: number;
  rewatched_from_sec?: number;
  rewatched_to_sec?: number;
}

export interface VideoSeekRewoundProps {
  from_time_sec: number;
  to_time_sec: number;
  rewound_sec: number;
  watched_sec: number;
  watch_duration_sec: number;
  watch_percent: number;
  completion_percent: number;
  video_duration_sec: number;
  content_source: ContentSource;
  content_category?: VideoCategory;
  video_title?: string;
  creator_name?: string;
}

export interface VideoFullscreenToggledProps extends VideoBase {
  fullscreen: boolean;
}

export interface VideoVolumeChangedProps extends VideoBase {
  volume_level: number;
}

export interface VideoAbandonedProps {
  watched_sec: number;
  watch_duration_sec: number;
  watch_percent: number;
  completion_percent: number;
  video_duration_sec: number;
  content_source: ContentSource;
  content_category?: VideoCategory;
  video_title?: string;
  creator_name?: string;
}

export interface LikeAddedProps extends EngagementBase {}
export interface LikeRemovedProps extends EngagementBase {}
export interface CommentSubmittedProps extends EngagementBase {
  has_reply_to: boolean;
  char_count: number;
}
export interface FollowAddedProps {
  followed_user_id: string;
  followed_from: ContentSource;
}
export interface FollowRemovedProps {
  unfollowed_user_id: string;
}
export interface ShareInitiatedProps extends EngagementBase {
  share_method: ShareMethod;
}
export interface SubscriptionAddedProps {
  channel_handle: string;
  subscribed_from: ContentSource;
}
export interface SubscriptionRemovedProps {
  channel_handle: string;
  unsubscribed_from: string;
}

export interface SearchPerformedProps {
  search_id: string;
  query: string;
  result_count: number;
  search_type: 'all' | 'name' | 'description' | 'handle'; // ← add
  category_filter: string; // ← add (e.g. 'ALL', 'GAMING')
  context: 'channels_page' | 'feed_channels_page';
}
export interface SearchResultClickedProps {
  search_id: string;
  metric_version: 1;
  query: string;
  result_position: number;
  result_content_id: string;
  result_type: ContentType; // now includes 'channel'
  context: SearchPerformedProps['context'];
  channel_handle?: string; // ← add (channel-specific)
  channel_category?: string; // ← add
}
export interface SearchResultConsumedProps {
  search_id: string;
  result_content_id: string;
  result_type: 'channel' | 'video';
  context: SearchPerformedProps['context'];
  active_consumption_ms: number;
  required_consumption_ms: 30000;
  metric_version: 1;
}
export interface SearchResultImpressionProps {
  search_id: string;
  result_position: number;
  result_content_id: string;
  result_type: 'channel' | 'video';
  context: SearchPerformedProps['context'];
  metric_version: 1;
}
export interface ProfileViewedProps {
  viewed_profile_id: string;
  ad_id?: string | null;
}
export interface NotificationOpenedProps {
  notification_id: number;
  metric_version: 1;
  surface: 'notifications_page' | 'dropdown';
}
export interface ExternalLinkClickedProps {
  url: string;
  ad_id?: string | null;
  link_context: LinkContext;
}

interface AdBase {
  ad_duration_sec: number;
  watched_sec: number;
  exposure_number: number; // for frequency fatigue
}
export interface AdImpressionProps extends AdBase {
  ad_format: AdFormat;
  is_skippable: boolean;
}
export interface AdProgressReachedProps extends AdBase {
  milestone: AdMilestone;
}
export interface AdCompletedProps extends AdBase {}
export interface AdSkippedProps {
  ad_duration_sec: number;
  watched_sec: number;
  exposure_number: number;
}
export interface AdClickedProps {
  ad_id: string;
  click_type: 'cta' | 'banner' | 'overlay';
}

export interface AccountSignedUpProps {
  signup_method: AuthMethod;
  referrer?: string;
}
export interface AccountSignedInProps {
  signin_method: AuthMethod;
  days_since_last_active?: number; // > THRESHOLDS.RESURRECTION_DAYS = resurrected
  is_resurrected?: boolean; // true if days_since_last_active > RESURRECTION_DAYS
}
export interface AccountSignedOutProps {}
export interface AccountDeletedProps {
  reason?: string;
}

// Lifecycle milestone properties
export interface OnboardingStartedProps {
  signup_method: AuthMethod;
}
export interface OnboardingCompletedProps {
  signup_method: AuthMethod;
  time_to_complete_sec?: number; // seconds from ONBOARDING_STARTED to ONBOARDING_COMPLETED
}
export interface ProfileCompletedProps {
  fields_completed: string[]; // e.g. ['username', 'name', 'bio', 'profilePhoto']
  time_to_complete_sec?: number; // seconds from signup to profile completion
}
export interface FirstPostProps {
  post_id: string;
  has_media: boolean;
  media_count: number;
}
export interface FirstVideoProps {
  video_id: string;
  file_size?: number;
  video_title?: string;
}
export interface FirstCommentProps {
  post_id: string;
  comment_id: string;
}
export interface FirstFollowProps {
  followed_user_id: string;
}
export interface FirstLikeProps {
  post_id: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. SCHEMA
//    Single Zod schema for the wire format.
//    Imported by: route.ts (API validation) and event-tracker.ts (send shape).
//    One place. If the shape changes, change it here.
// ─────────────────────────────────────────────────────────────────────────────

// Zod schemas for account lifecycle events (used for validation in API route)
export const AccountSignedUpSchema = z.object({
  signup_method: z.enum([AUTH_METHOD.EMAIL, AUTH_METHOD.GOOGLE, AUTH_METHOD.APPLE]),
  referrer: z.string().optional(),
});
export const AccountSignedInSchema = z.object({
  signin_method: z.enum([AUTH_METHOD.EMAIL, AUTH_METHOD.GOOGLE, AUTH_METHOD.APPLE]),
  days_since_last_active: z.number().int().nullable().optional(),
  is_resurrected: z.boolean().optional(),
});
export const AccountSignedOutSchema = z.object({});
export const AccountDeletedSchema = z.object({
  reason: z.string().optional(),
});

// Zod schemas for lifecycle milestone events
export const OnboardingStartedSchema = z.object({
  signup_method: z.enum([AUTH_METHOD.EMAIL, AUTH_METHOD.GOOGLE, AUTH_METHOD.APPLE]),
});
export const OnboardingCompletedSchema = z.object({
  signup_method: z.enum([AUTH_METHOD.EMAIL, AUTH_METHOD.GOOGLE, AUTH_METHOD.APPLE]),
  time_to_complete_sec: z.number().int().nullable().optional(),
});
export const ProfileCompletedSchema = z.object({
  fields_completed: z.array(z.string()),
  time_to_complete_sec: z.number().int().nullable().optional(),
});
export const FirstPostSchema = z.object({
  post_id: z.string(),
  has_media: z.boolean(),
  media_count: z.number().int(),
});
export const FirstVideoSchema = z.object({
  video_id: z.string(),
  file_size: z.number().int().nullable().optional(),
});
export const FirstCommentSchema = z.object({
  post_id: z.string(),
  comment_id: z.string(),
});
export const FirstFollowSchema = z.object({
  followed_user_id: z.string(),
});
export const FirstLikeSchema = z.object({
  post_id: z.string(),
});

export const WireEventSchema = z.object({
  event_id: z.string().optional(),
  event_name: z.string().min(1),
  user_id: z.string().nullable().optional(),
  anonymous_id: z.string().nullable().optional(),
  session_id: z.string().min(1),
  device_type: z.enum([DEVICE_TYPE.MOBILE, DEVICE_TYPE.TABLET, DEVICE_TYPE.DESKTOP]),
  platform: z.enum([PLATFORM.WEB, PLATFORM.IOS, PLATFORM.ANDROID]),
  content_id: z.string().nullable().optional(),
  creator_id: z.string().nullable().optional(),
  ad_id: z.string().nullable().optional(),
  experiment_id: z.string().nullable().optional(),
  variant_id: z.string().nullable().optional(),
  timestamp: z.string().datetime(),
  properties: z.string().optional(), // JSON string — ClickHouse String column
});

export const WireBatchSchema = z.object({
  events: z.array(WireEventSchema).min(1).max(50),
});

export type WireEvent = z.infer<typeof WireEventSchema>;
