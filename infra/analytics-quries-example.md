## Analytics Query Examples:

Basic queries to get started with analytics. These are just examples and should be adjusted based on your needs.

-- ═══════════════════════════════════════════════════════════════════════════
-- analytics-queries.sql
-- Reference queries for every metric in the Analytics Requirements Dashboard.
-- Run against ClickHouse `analytics.events` table.
--
-- These queries ARE the proof that your event schema works.
-- If a query can't be written cleanly, the event is missing a field.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── Materialized columns (run once after ALTER TABLE) ───────────────────────
-- These extract frequently-queried JSON fields into fast columns.
-- IMPORTANT: Add these to your ClickHouse table, they make queries 10x faster
-- and allow using content_source in ORDER BY / WHERE without JSONExtract.

ALTER TABLE analytics.events
ADD COLUMN IF NOT EXISTS content_source LowCardinality(String)
MATERIALIZED JSONExtractString(properties, 'content_source');

ALTER TABLE analytics.events
ADD COLUMN IF NOT EXISTS object_type LowCardinality(String)
MATERIALIZED JSONExtractString(properties, 'object_type');

ALTER TABLE analytics.events
ADD COLUMN IF NOT EXISTS watch_percent UInt8
MATERIALIZED toUInt8OrZero(JSONExtractString(properties, 'watch_percent'));

ALTER TABLE analytics.events
ADD COLUMN IF NOT EXISTS milestone UInt8
MATERIALIZED toUInt8OrZero(JSONExtractString(properties, 'milestone'));

-- ════════════════════════════════════════════════════════════════════════════
-- B. RETENTION METRICS
-- ════════════════════════════════════════════════════════════════════════════

-- ── Session Duration ─────────────────────────────────────────────────────────
-- avg / median session duration per day
SELECT
toDate(timestamp) AS date,
avg(JSONExtractUInt(properties, 'duration_sec')) AS avg_duration_sec,
median(JSONExtractUInt(properties, 'duration_sec')) AS median_duration_sec,
count() AS total_sessions
FROM analytics.events
WHERE event_name = 'SessionEnded'
AND event_date >= today() - 30
GROUP BY date
ORDER BY date;

-- ── Time to First Meaningful Action (TTFMA) ──────────────────────────────────
-- Meaningful = LikeAdded | CommentSubmitted | FollowAdded | ShareInitiated |
-- VideoProgressReached with milestone=25 (≥25% = "watched ≥30%")
-- Target: median < 60 seconds
WITH
session_starts AS (
SELECT session_id, min(timestamp) AS session_start
FROM analytics.events
WHERE event_name = 'SessionStarted'
GROUP BY session_id
),
first_meaningful AS (
SELECT session_id, min(timestamp) AS first_action
FROM analytics.events
WHERE event_name IN (
'LikeAdded', 'CommentSubmitted', 'FollowAdded',
'ShareInitiated', 'VideoProgressReached'
)
AND (event_name != 'VideoProgressReached' OR milestone >= 25)
GROUP BY session_id
)
SELECT
median(dateDiff('second', ss.session_start, fm.first_action)) AS median_ttfma_sec,
avg(dateDiff('second', ss.session_start, fm.first_action)) AS avg_ttfma_sec
FROM session_starts ss
JOIN first_meaningful fm USING (session_id)
WHERE dateDiff('second', ss.session_start, fm.first_action) > 0;

-- ── D1 / D7 / D30 Retention ──────────────────────────────────────────────────
-- Cohort = week of signup. Return = any SessionStarted on the target day.
-- "Active on day N" = active in the window [N*24h, (N+1)*24h] after signup.
WITH
cohorts AS (
SELECT
user*id,
min(timestamp) AS signup_time,
toMonday(min(timestamp)) AS cohort_week
FROM analytics.events
WHERE event_name = 'AccountSignedUp' AND user_id IS NOT NULL
GROUP BY user_id
),
active_days AS (
SELECT DISTINCT
e.user_id,
dateDiff('hour', c.signup_time, e.timestamp) AS hours_after_signup
FROM analytics.events e
JOIN cohorts c ON e.user_id = c.user_id
WHERE e.event_name = 'SessionStarted'
)
SELECT
c.cohort_week,
count(DISTINCT c.user_id) AS cohort_size,
-- Day 1: active 24–48h after signup
countDistinctIf(ad.user_id, ad.hours_after_signup BETWEEN 24 AND 48) AS day1_retained,
-- Day 7: active 168–192h after signup
countDistinctIf(ad.user_id, ad.hours_after_signup BETWEEN 168 AND 192) AS day7_retained,
-- Day 30: active 720–744h after signup
countDistinctIf(ad.user_id, ad.hours_after_signup BETWEEN 720 AND 744) AS day30_retained,
round(day1_retained / cohort_size * 100, 1) AS d1*pct,
round(day7_retained / cohort_size * 100, 1) AS d7_pct,
round(day30_retained / cohort_size \* 100, 1) AS d30_pct
FROM cohorts c
LEFT JOIN active_days ad ON c.user_id = ad.user_id
GROUP BY c.cohort_week
ORDER BY c.cohort_week;

-- ── Skip Rate by Content Source ───────────────────────────────────────────────
-- The most important personalization metric.
-- Answers: are our homepage*feed recommendations better than related_videos?
SELECT
content_source,
count() AS total_plays,
countIf(event_name = 'VideoSkipped') AS skipped,
round(countIf(event_name = 'VideoSkipped') / count() * 100, 1) AS skip*rate_pct,
round(countIf(event_name = 'VideoAbandoned') / count() * 100, 1) AS abandon_rate_pct
FROM analytics.events
WHERE event_name IN ('VideoPlayStarted', 'VideoSkipped', 'VideoAbandoned')
AND event_date >= today() - 30
AND content_source != ''
GROUP BY content_source
ORDER BY total_plays DESC;

-- ════════════════════════════════════════════════════════════════════════════
-- C. PERSONALIZATION METRICS
-- ════════════════════════════════════════════════════════════════════════════

-- ── Content Category Affinity ────────────────────────────────────────────────
-- watch_time per category / total watch_time per user
-- Answers: what categories does each user prefer?
SELECT
user_id,
JSONExtractString(properties, 'content_category') AS category,
sum(JSONExtractUInt(properties, 'watched_sec')) AS watch_time_sec,
sum(sum(JSONExtractUInt(properties, 'watched_sec'))) OVER (PARTITION BY user_id) AS total_watch_time_sec,
round(watch_time_sec / total_watch_time_sec \* 100, 1) AS affinity_pct
FROM analytics.events
WHERE event_name = 'VideoProgressReached'
AND milestone = 100 -- only count completed views for affinity
AND user_id IS NOT NULL
AND event_date >= today() - 30
GROUP BY user_id, category
ORDER BY user_id, affinity_pct DESC;

-- ── Watch Completion Rate ────────────────────────────────────────────────────
-- completion_rate = min(watched_sec / video_duration_sec, 1.0) per video
SELECT
content_id AS video_id,
count() AS total_plays,
avg(least(
JSONExtractFloat(properties, 'watched_sec') /
nullIf(JSONExtractFloat(properties, 'video_duration_sec'), 0),
1.0
)) AS avg_completion_rate,
countIf(milestone = 100) / count() AS full_watch_rate
FROM analytics.events
WHERE event_name IN ('VideoProgressReached', 'VideoSkipped', 'VideoAbandoned')
AND event_date >= today() - 7
GROUP BY video_id
ORDER BY avg_completion_rate DESC;

-- ── Discovery Rate ────────────────────────────────────────────────────────────
-- views_from_unfollowed / total_views
-- Target: 30–50%
SELECT
toDate(timestamp) AS date,
count() AS total_plays,
countIf(NOT JSONExtractBool(properties, 'is_creator_followed')) AS unfollowed_plays,
round(unfollowed_plays / total_plays \* 100, 1) AS discovery_rate_pct
FROM analytics.events
WHERE event_name = 'VideoPlayStarted'
AND event_date >= today() - 30
GROUP BY date
ORDER BY date;

-- ── Consumption Style Classification ────────────────────────────────────────
-- Passive: 0 interactions. Interactive: ≥1 like/session. Community: ≥1 follow/share/comment
SELECT
user_id,
countIf(event_name = 'LikeAdded') AS likes,
countIf(event_name = 'CommentSubmitted') AS comments,
countIf(event_name = 'ShareInitiated') AS shares,
countIf(event_name = 'FollowAdded') AS follows,
-- Multi-label (user can be multiple types)
if(likes = 0 AND comments = 0 AND shares = 0 AND follows = 0, 'Passive', '') AS style_passive,
if(likes >= 1, 'Interactive', '') AS style_interactive,
if(follows + shares + comments >= 1, 'Community', '') AS style_community
FROM analytics.events
WHERE user_id IS NOT NULL
AND event_date >= today() - 7
GROUP BY user_id;

-- ════════════════════════════════════════════════════════════════════════════
-- D. MONETIZATION METRICS
-- ════════════════════════════════════════════════════════════════════════════

-- ── Ad Viewability Rate ──────────────────────────────────────────────────────
-- Viewable = ad watched ≥ 50% (milestone = 50)
SELECT
toDate(timestamp) AS date,
countIf(event_name = 'AdImpression') AS total_impressions,
countIf(event_name = 'AdProgressReached' AND milestone = 50) AS viewable_impressions,
round(viewable_impressions / total_impressions \* 100, 1) AS viewability_rate_pct
FROM analytics.events
WHERE event_name IN ('AdImpression', 'AdProgressReached')
AND event_date >= today() - 30
GROUP BY date
ORDER BY date;

-- ── Ad Skip Rate ─────────────────────────────────────────────────────────────
-- Only skippable ads count in denominator
SELECT
ad_id,
countIf(event_name = 'AdImpression'
AND JSONExtractBool(properties, 'is_skippable')) AS skippable_impressions,
countIf(event_name = 'AdSkipped') AS skipped,
round(skipped / skippable_impressions \* 100, 1) AS skip_rate_pct
FROM analytics.events
WHERE event_name IN ('AdImpression', 'AdSkipped')
AND event_date >= today() - 30
AND ad_id IS NOT NULL
GROUP BY ad_id
ORDER BY skip_rate_pct DESC;

-- ── Frequency Fatigue ────────────────────────────────────────────────────────
-- engagement_rate[exposure_1] - engagement_rate[exposure_n]
-- Positive delta = fatigue (engagement dropping with more exposures)
SELECT
ad_id,
JSONExtractUInt(properties, 'exposure_number') AS exposure_n,
count() AS impressions,
countIf(event_name = 'AdClicked') / count() AS click_rate
FROM analytics.events
WHERE event_name IN ('AdImpression', 'AdClicked')
AND event_date >= today() - 30
AND ad_id IS NOT NULL
GROUP BY ad_id, exposure_n
ORDER BY ad_id, exposure_n;

-- ── Time to Conversion ───────────────────────────────────────────────────────
-- conversion.timestamp - ad_impression.timestamp
-- View attribution: 7 days. Click attribution: 30 days.
WITH
ad_views AS (
SELECT user_id, ad_id, timestamp AS view_time
FROM analytics.events
WHERE event_name = 'AdImpression' AND user_id IS NOT NULL
),
conversions AS (
SELECT
user_id,
ad_id,
timestamp AS conversion_time,
event_name AS conversion_type
FROM analytics.events
WHERE event_name IN ('ProfileViewed', 'ExternalLinkClicked')
AND ad_id IS NOT NULL
)
SELECT
c.ad_id,
c.conversion_type,
median(dateDiff('minute', av.view_time, c.conversion_time)) AS median_minutes_to_convert,
count() AS conversions
FROM conversions c
JOIN ad_views av ON c.user_id = av.user_id AND c.ad_id = av.ad_id
WHERE dateDiff('day', av.view_time, c.conversion_time) <= 7 -- view attribution window
GROUP BY c.ad_id, c.conversion_type;

-- ════════════════════════════════════════════════════════════════════════════
-- ONBOARDING FUNNEL
-- ════════════════════════════════════════════════════════════════════════════

-- Q: What % of new users complete all 3 onboarding steps within 7 days?
-- Step 1: Watch first video ≥50% (VideoProgressReached milestone=50)
-- Step 2: First interaction (LikeAdded | CommentSubmitted | ShareInitiated)
-- Step 3: First follow (FollowAdded)

WITH new*users AS (
SELECT user_id, min(timestamp) AS signup_time
FROM analytics.events
WHERE event_name = 'AccountSignedUp' AND user_id IS NOT NULL
AND event_date >= today() - 37 -- allow 7d window + 30d lookback
GROUP BY user_id
)
SELECT
count(DISTINCT nu.user_id) AS new_signups,
countDistinctIf(e.user_id,
e.event_name = 'VideoProgressReached'
AND e.milestone >= 50
AND dateDiff('day', nu.signup_time, e.timestamp) <= 7) AS step1_watched_50pct,
countDistinctIf(e.user_id,
e.event_name IN ('LikeAdded','CommentSubmitted','ShareInitiated')
AND dateDiff('day', nu.signup_time, e.timestamp) <= 7) AS step2_first_interaction,
countDistinctIf(e.user_id,
e.event_name = 'FollowAdded'
AND dateDiff('day', nu.signup_time, e.timestamp) <= 7) AS step3_first_follow,
round(step1_watched_50pct / new_signups * 100, 1) AS step1*pct,
round(step2_first_interaction / new_signups * 100, 1) AS step2_pct,
round(step3_first_follow / new_signups \* 100, 1) AS step3_pct
FROM new_users nu
LEFT JOIN analytics.events e ON nu.user_id = e.user_id;
