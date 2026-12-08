# Analytics System Guide

**Audience:** Engineers building or extending analytics, recommendations, or admin dashboards in Amanah.
**Status:** Living document. Update this file whenever you add a metric, event, script, or dashboard.

---

## 1. Architecture Overview

```mermaid
flowchart LR
    A[Client / Server code] -->|track events| B[event-tracker.ts / event-producer.ts]
    B -->|POST| C[/api/events/]
    C -->|produce| D[Kafka topic: events]
    D --> E[ClickHouse Kafka engine table]
    E -->|materialized view| F[analytics.events]
    F -->|daily batch queries| G[Aggregation scripts]
    G -->|upsert| H[(Postgres via Prisma)]
    H --> I[Admin API routes]
    I --> J[Admin dashboards]
    H --> K[Recommendation engine]
```

**Two storage layers, two purposes:**

| Layer                               | What lives here                                                                                                             | Why                                                                                                                       |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **ClickHouse** (`analytics.events`) | Every raw event ever tracked, partitioned by month, 18-month TTL                                                            | Cheap to store, fast to scan over time windows. Never queried directly by the UI — too slow for a request/response cycle. |
| **Postgres** (via Prisma)           | Pre-computed daily/rolling metrics (`UserContentMetrics`, `UserEngagementMetrics`, `VideoScore`, `AdCampaignMetrics`, etc.) | Fast, indexed, request-time reads for dashboards and the recommendation engine.                                           |

**Golden rule:** dashboards and APIs read from Postgres (fast). Only the nightly aggregation scripts (and two dashboard widgets that need daily trend data — see §6) query ClickHouse directly.

---

## 2. Event Pipeline

### 2.1 Event definitions — single source of truth

**File:** [src/lib/analytics-events.ts](../src/lib/analytics-events.ts)

Everything about an event lives here:

- `EVENTS` — every event name as a constant (`EVENTS.VIDEO_PLAY_STARTED`, `EVENTS.LIKE_ADDED`, …). Never hardcode an event name string elsewhere.
- `THRESHOLDS` — every business rule as a named constant (`VIDEO_SKIP_SEC = 3`, `VIDEO_BOUNCE_SEC = 5`, `CHURN_DAYS = 30`, …). If a rule changes, change it here only.
- Typed `Props` interfaces + Zod schemas per event — the shape of the `properties` JSON blob for that event.
- Enums: `CONTENT_SOURCE`, `CONTENT_TYPE`, `DEVICE_TYPE`, `PLATFORM`, `AD_FORMAT`, `SHARE_METHOD`, `AUTH_METHOD`, `LINK_CONTEXT`, `VIDEO_MILESTONE`, `AD_MILESTONE`.

**Event categories (57 events total):**

| Category   | Events                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session    | `SessionStarted`, `SessionHeartbeat`, `SessionEnded`                                                                                                                                                                      |
| Page       | `PageViewed`                                                                                                                                                                                                              |
| Video      | `VideoPlayStarted`, `VideoPlayPaused`, `VideoPlayResumed`, `VideoProgressReached`, `VideoSkipped`, `VideoBounced`, `VideoAbandoned`, `VideoSeekRewound`, `VideoRewatched`, `VideoFullscreenToggled`, `VideoVolumeChanged` |
| Engagement | `LikeAdded`, `LikeRemoved`, `CommentSubmitted`, `FollowAdded`, `FollowRemoved`, `ShareInitiated`, `SubscriptionAdded`, `SubscriptionRemoved`                                                                              |
| Navigation | `SearchPerformed`, `SearchResultClicked`, `ProfileViewed`, `ExternalLinkClicked`                                                                                                                                          |
| Ads        | `AdImpression`, `AdProgressReached`, `AdCompleted`, `AdSkipped`, `AdClicked`                                                                                                                                              |
| Account    | `AccountSignedUp`, `AccountSignedIn`, `AccountSignedOut`, `AccountDeleted`                                                                                                                                                |
| Lifecycle  | `OnboardingStarted`, `OnboardingCompleted`, `ProfileCompleted`, `FirstPost`, `FirstVideo`, `FirstComment`, `FirstFollow`, `FirstLike`                                                                                     |

**Conversion Proxy:** there is no dedicated `ConversionEvent`. The convention is: **`ExternalLinkClicked` with a non-null `ad_id`** counts as a conversion, attributed back to the `AdClicked` event with the same `ad_id` + `user_id` within 7 days. See `queryTimeToConversion` in [scripts/aggregate-ad-metrics.mjs](../scripts/aggregate-ad-metrics.mjs).

### 2.2 Tracking events (client + server)

- **Client-side:** [src/lib/event-tracker.ts](../src/lib/event-tracker.ts) — batches events (10 events or 2s timeout), manages `session_id`, sends via `navigator.sendBeacon('/api/events', …)`.
- **Server-side producer:** [src/lib/event-producer.ts](../src/lib/event-producer.ts) — Kafka client, batches (10 events or 1s), re-queues on failure.
- **Ingestion route:** [src/app/api/events/route.ts](../src/app/api/events/route.ts) — `POST /api/events`, validates with Zod (`WireEventSchema`/`WireBatchSchema`), rate-limited, forwards to Kafka.
- **React hooks:** `useVideoAnalytics`, `useEngagementTracking`, `useSearchTracking`, `useNavigationTracking`, `useAnalyticsTracking` in `src/hooks/` — use these instead of calling the tracker directly from components.

**To add a new event:**

1. Add the name to `EVENTS` in `analytics-events.ts`.
2. Define its `Props` interface + Zod schema in the same file.
3. Fire it from the relevant hook or component via the tracker.
4. If it needs a new threshold, add it to `THRESHOLDS` — don't hardcode the number at the call site.

### 2.3 ClickHouse schema

**Files:** [infra/clickhouse/](../infra/clickhouse/)

| File                   | Purpose                                                                                                                                                                                       |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `001_database.sql`     | `CREATE DATABASE analytics`                                                                                                                                                                   |
| `002_events_kafka.sql` | `analytics.events_kafka` — Kafka engine table, consumes topic `events`                                                                                                                        |
| `003_events_table.sql` | `analytics.events` — the actual MergeTree table. Partitioned by month (`toYYYYMM(event_date)`), ordered by `(event_date, event_name, platform, user_id, content_id, timestamp)`, 18-month TTL |
| `004_events_mv.sql`    | Materialized view — parses Kafka rows into `analytics.events`                                                                                                                                 |

**`analytics.events` columns:** `event_id`, `event_name`, `user_id`, `session_id`, `device_type`, `platform`, `content_id`, `creator_id`, `ad_id`, `experiment_id`, `variant_id`, `timestamp`, `event_date` (materialized), `properties` (JSON string), plus `kafka_topic`/`kafka_partition`/`kafka_offset`.

**Querying `properties`:** it's a raw JSON string column. Use ClickHouse JSON functions:

```sql
JSONExtractString(properties, 'content_category')
JSONExtractFloat(properties, 'watched_sec')
JSONExtractUInt8(properties, 'is_creator_followed')
```

### 2.4 Local dev setup

```bash
docker compose -f infra/docker-compose.analytics.yml up -d
```

`.env.local`:

```env
KAFKA_BROKERS=localhost:29092
KAFKA_EVENTS_TOPIC=events
CLICKHOUSE_HOST=http://localhost:8123
CLICKHOUSE_USER=default
CLICKHOUSE_PASSWORD=
```

Verify events are flowing:

```bash
curl -s "http://localhost:8123/?user=default&password=" \
  --data "SELECT event_name, count() FROM analytics.events GROUP BY event_name ORDER BY count() DESC"
```

---

## 3. Postgres Models (Prisma)

All in [prisma/schema.prisma](../prisma/schema.prisma).

### 3.1 `UserContentMetrics` — Persona & Content Personalization (9 metrics)

One-to-one with `User`. Computed daily by `scripts/aggregate-user-metrics.mjs`. 7-day and 30-day windows for most fields.

| Field                             | Type       | Metric                                                                               |
| --------------------------------- | ---------- | ------------------------------------------------------------------------------------ |
| `categoryAffinity7d` / `30d`      | `Json?`    | Content Category Affinity — `{ "EDUCATION": 0.45, … }`, % of watch time per category |
| `watchCompletionRate7d` / `30d`   | `Float`    | Watch Completion Rate — `avg(min(watched/duration, 1.0))`                            |
| `interactionDensity7d` / `30d`    | `Float`    | Interaction Density — interactions per minute watched                                |
| `consumptionStyle`                | `String[]` | Consumption Style — multi-label (see §3.1.1)                                         |
| `creatorLoyalty7d` / `30d`        | `Float`    | Creator Loyalty — fraction of sessions dominated by the user's top creator           |
| `topCreatorId`                    | `String?`  | The user's most-watched creator                                                      |
| `sessionIntent`                   | `String?`  | Session Intent — dominant bucket (30-day only, see §3.1.2)                           |
| `sessionIntentDistribution`       | `Json?`    | `{ quick, casual, deep_dive, binge }` fractions (30-day only)                        |
| `contentDiversityScore7d` / `30d` | `Float`    | Content Diversity Score — Shannon entropy of category distribution, normalized 0–1   |
| `discoveryRate7d` / `30d`         | `Float`    | Discovery Rate — fraction of plays from non-followed creators                        |
| `skipRate7d` / `30d`              | `Float`    | Skip Rate — fraction of plays skipped within `THRESHOLDS.VIDEO_SKIP_SEC` (3s)        |
| `computedAt`                      | `DateTime` | Last computation timestamp                                                           |

#### 3.1.1 Consumption Style thresholds (multi-label)

```
binge_watcher      any session > 60min OR sessionIntentDistribution.binge > 0.2
deep_viewer        watchCompletionRate30d >= 0.75
skimmer            watchCompletionRate30d < 0.25 OR skipRate30d > 0.30
social_viewer      interactionDensity30d >= 2.0
passive_consumer   interactionDensity30d < 0.1 AND watchCompletionRate30d < 0.50
discovery_seeker   discoveryRate30d > 0.60
loyal_follower     creatorLoyalty30d > 0.70
```

Defaults to `["passive_consumer"]` if nothing matches.

#### 3.1.2 Session Intent buckets

```
quick       < 5 min
casual      5–20 min
deep_dive   20–60 min
binge       60+ min
```

Session Intent is **30-day only by design** — no 7-day variant exists in the schema. If you need one, add `sessionIntentDistribution7d` rather than repurposing the existing field.

### 3.2 `UserEngagementMetrics` — Retention & Churn

One-to-one with `User`. Two script writes into it: the legacy engagement-risk aggregator and `scripts/aggregate-retention-metrics.mjs`.

| Field                                                                                                                                          | Type      | Metric                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------- |
| `totalSessionTime`, `avgSessionDuration`, `lastActiveAt`, `daysSinceLastActive`, `consecutiveDaysActive`                                       | —         | Legacy session/activity fields                                                                       |
| `totalPageViews`, `totalPosts`, `totalComments`, `totalLikes`, `totalVideosWatched`, `totalVideosUploaded`, `totalFollowers`, `totalFollowing` | —         | Legacy engagement depth counters                                                                     |
| `isAtRisk`, `riskScore`, `isChurned`, `churnedAt`, `churnReason`                                                                               | —         | Legacy churn flags (risk scoring in `src/lib/analytics/event-tracker.ts`)                            |
| `sessionFrequency7d` / `30d`                                                                                                                   | `Float`   | Session Frequency — avg sessions/day                                                                 |
| `medianTimeBetweenSessionsHours`                                                                                                               | `Float`   | Time Between Sessions — median hours between consecutive sessions (30d)                              |
| `onboardingCompletionDays`                                                                                                                     | `Int?`    | Onboarding Completion — days from signup to `ONBOARDING_COMPLETED`, null if not completed within 30d |
| `lastEventBeforeInactive`                                                                                                                      | `String?` | Inactivity Trigger — last `ContentInteraction.interaction` before a 7-day session gap                |

**Session Duration and TTFMA** are _not_ stored on this model — they're computed on-demand from `UserSession` (Postgres) and ClickHouse (`SessionEnded.time_to_first_action_sec`) directly inside the retention API route, since they're trend-chart data (see §5.3).

### 3.3 `VideoScore` — Content Performance / Attention Quality

One-to-one with `Video`. Computed daily by `scripts/aggregate-video-analytics.mjs`.

| Field               | Metric                                                                            |
| ------------------- | --------------------------------------------------------------------------------- |
| `trendingScore`     | Weighted composite: `views*0.4 + likes*0.3 + comments*0.2 + completion*100*0.1`   |
| `engagementRate`    | `(likes + comments) / views`, capped 0–1                                          |
| `avgCompletionRate` | `avg(watched/duration)`, capped 0–1                                               |
| `viewVelocity`      | Fraction of lifetime views earned in the last 7 days                              |
| `attentionScore`    | **Attention Quality Score** — `min(1, completion*0.6 + engagement*0.4)`           |
| `rpmCents`          | **Creator RPM** — stub, always `0`. Blocked until a revenue/payment event exists. |

### 3.4 `AdCampaignMetrics` — Advertiser Performance

Many-to-one with `AdCampaign`, one row per campaign per day (`@@unique([campaignId, date])`). Computed by `scripts/aggregate-ad-metrics.mjs`.

| Field                                     | Metric                                                                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `viewabilityRate`                         | Ad Viewability — watched ≥50% of duration ÷ impressions                                            |
| `interactionRate`                         | Ad Interaction Rate — clicks ÷ viewable impressions                                                |
| `skipRate`                                | Ad Skip Rate — skipped ÷ skippable impressions                                                     |
| `frequencyFatigueScore`                   | Frequency Fatigue — completion-rate drop from exposure #1 to #5+, 0 (none) to 1 (total drop)       |
| `audienceSegmentMatchRate`                | Audience Segment Match — viewers whose `UserSegment.segmentType` is in `AdCampaign.targetSegments` |
| `adLoadImpact`                            | Ad Load Impact — `avg(SessionEnded.engagement_rate)` with ads minus without ads                    |
| `conversions`, `avgTimeToConversionHours` | Time to Conversion — see Conversion Proxy convention in §2.1                                       |

### 3.5 Other analytics models (pre-existing, unchanged by this system)

`UserSession`, `FeatureUsageEvent`, `UserLifecycleEvent`, `UserFeedback`, `ContentInteraction`, `VideoDailyAnalytics`, `VideoStats`, `UserSegment`, `AdCampaign`, `AdCreative`, `AdImpression` — see `prisma/schema.prisma` directly for full field lists.

---

## 4. Aggregation Scripts

All in [scripts/](../scripts/), all follow the same shape: `dotenv/config` → Prisma (with `PrismaPg` adapter) → optional ClickHouse client → compute → batched `upsert` (groups of 100) → disconnect.

| Script                            | Reads from                                                                | Writes to                                         | Cron (ecosystem.config.js) |
| --------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------- |
| `aggregate-video-analytics.mjs`   | Postgres (`VideoView`, `VideoLike`, `VideoComment`, `WatchHistory`)       | `VideoDailyAnalytics`, `VideoStats`, `VideoScore` | 02:00 daily                |
| `aggregate-user-metrics.mjs`      | ClickHouse (`analytics.events`)                                           | `UserContentMetrics`                              | 03:00 daily                |
| `aggregate-retention-metrics.mjs` | Postgres only (`UserSession`, `UserLifecycleEvent`, `ContentInteraction`) | `UserEngagementMetrics`                           | 03:30 daily                |
| `aggregate-ad-metrics.mjs`        | ClickHouse + Postgres (`AdImpression`, `UserSegment`)                     | `AdCampaignMetrics`                               | 04:00 daily                |

**CLI flags** (all scripts support a scoped run for testing):

```bash
node scripts/aggregate-user-metrics.mjs --userId=<id>
node scripts/aggregate-retention-metrics.mjs --userId=<id>
node scripts/aggregate-ad-metrics.mjs --campaignId=<id>
```

**Run order matters** — later scripts don't depend on earlier ones' _output_, but the times are staggered to avoid DB load spikes. If you add a new script, append it after 04:00 unless it has a real dependency.

### 4.1 Adding a new aggregation script

1. Copy the shape of the closest existing script (ClickHouse-based → `aggregate-user-metrics.mjs`; Postgres-only → `aggregate-retention-metrics.mjs`).
2. Keep queries minimal — batch-fetch everything up front (2–4 queries), do the per-user math in Node.js. Don't loop queries per user.
3. Upsert in batches of 100 via `prisma.$transaction`.
4. Add the `--userId=` (or equivalent) CLI flag for targeted testing.
5. Register it in `ecosystem.config.js` with a `cron_restart` schedule.

---

## 5. API Routes

All admin routes follow the same auth pattern: `getServerUser()` → look up `dbUser.role` → require `UserRole.ADMIN` → `403` otherwise. All are `export const dynamic = 'force-dynamic'`.

| Route                                        | Returns                                                                                                                                   | Auth                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `GET /api/analytics/user/metrics`            | Caller's own `UserContentMetrics` row                                                                                                     | Any authenticated user |
| `GET /api/analytics/user/metrics?userId=xxx` | Any user's metrics                                                                                                                        | Admin only             |
| `GET /api/analytics/admin/persona`           | Platform-wide consumption style / session intent / category affinity aggregates                                                           | Admin                  |
| `GET /api/analytics/admin/content`           | Top/bottom videos by completion, category performance, watch time trend, abandonment rate                                                 | Admin                  |
| `GET /api/analytics/admin/retention`         | Cohort retention grid, churn summary, session frequency histogram, onboarding funnel, inactivity triggers, session duration + TTFMA trend | Admin                  |
| `GET /api/analytics/admin/creator`           | Creator leaderboard by attention score, platform averages                                                                                 | Admin                  |
| `GET /api/analytics/admin/advertiser`        | Per-campaign ad metrics, platform-wide ad averages                                                                                        | Admin                  |
| `GET /api/analytics/engagement`              | Legacy DAU/WAU/MAU dashboard data                                                                                                         | Admin                  |

### 5.1 ClickHouse from an API route

**File:** [src/lib/clickhouse.ts](../src/lib/clickhouse.ts)

```ts
import { queryClickHouse, isClickHouseConfigured } from '@/lib/clickhouse';

const rows = await queryClickHouse<{ date: string; avg_ttfma_sec: string }>(`
  SELECT toDate(timestamp) AS date, avg(...) AS avg_ttfma_sec
  FROM analytics.events
  WHERE event_name = 'SessionEnded' AND event_date >= today() - 30
  GROUP BY date
`);
```

- `queryClickHouse<T>()` **never throws** — returns `[]` on any failure (including ClickHouse being completely unreachable) and logs the error. Callers should treat an empty result as "unavailable" and degrade gracefully (see the retention and content dashboards, which show a "ClickHouse unavailable" note instead of crashing).
- `getClickHouseClient()` returns `null` if `CLICKHOUSE_HOST` isn't set — analytics API routes must work in environments without ClickHouse configured (e.g. plain local dev, or CI builds).

### 5.2 Adding a new admin analytics route

1. Copy `src/app/api/analytics/admin/persona/route.ts` as your starting template — it has the full auth boilerplate.
2. Query Postgres for anything pre-aggregated (fast). Use `queryClickHouse` only for daily-trend data ClickHouse alone can answer quickly.
3. Round percentages/floats before returning (`Math.round(x * 1000) / 1000` pattern used throughout) — keeps JSON payloads small and avoids floating point noise in the UI.
4. Return `null` (not `0` or an empty array) for genuinely unavailable data so the frontend can distinguish "no data yet" from "value is zero".

### 5.3 Why some metrics are computed at request time, not in a script

Session Duration and TTFMA didn't get their own Postgres columns — they're daily _trend_ data (one point per day, not one value per user), so pre-aggregating them into a single row per user would lose the shape needed for a line chart. They're computed live inside `GET /api/analytics/admin/retention` instead. If a metric needs a **30-day daily series**, prefer this pattern over adding 30 columns to a model.

---

## 6. Admin Dashboards

All under `src/app/admin/analytics/*/page.tsx`, using `@tanstack/react-query` with a 120-second `refetchInterval`, dark theme (`bg-[#0a0a0a]` page / `bg-[#111111]` cards), and `recharts` for all charts.

| Dashboard                | Path                          | API                               | Key components                                                                                                         |
| ------------------------ | ----------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Engagement (legacy)      | `/admin/analytics/engagement` | `/api/analytics/engagement`       | `MetricCard`, `EngagementChart`, `FeatureUsageChart`, `AtRiskUsersTable`                                               |
| Persona Distribution     | `/admin/analytics/persona`    | `/api/analytics/admin/persona`    | `ConsumptionStyleChart`, `CategoryAffinityChart`, `SessionIntentChart`                                                 |
| Content Performance      | `/admin/analytics/content`    | `/api/analytics/admin/content`    | `CompletionRateTable`, `CategoryPerformanceChart` (includes abandonment bar), `WatchTimeTrendChart`                    |
| Retention & Churn        | `/admin/analytics/retention`  | `/api/analytics/admin/retention`  | `CohortRetentionGrid`, `SessionFrequencyChart`, `OnboardingFunnelChart`, `SessionMetricsTrendChart` (duration + TTFMA) |
| Creator Earnings & Reach | `/admin/analytics/creator`    | `/api/analytics/admin/creator`    | `CreatorLeaderboardTable`                                                                                              |
| Advertiser Performance   | `/admin/analytics/advertiser` | `/api/analytics/admin/advertiser` | `CampaignMetricsTable`                                                                                                 |

Shared components live in `src/app/admin/components/analytics/engagement/` (the `MetricCard` used everywhere) and per-dashboard folders (`persona/`, `content/`, `retention/`, `creator/`, `advertiser/`).

### 6.1 Adding a new dashboard

1. Create `src/app/admin/analytics/<name>/page.tsx` — copy the persona or retention page as a template (loading state, error state, `useQuery` pattern).
2. Create components under `src/app/admin/components/analytics/<name>/`.
3. Use `recharts` — match the existing dark theme colors: grid `#1f2937`, axis text `#9ca3af`, tooltip background `#1a1a1a` with border `#374151`.
4. Handle the empty-data case explicitly (every chart component in this system has a "No data yet" fallback) — dashboards must not crash before the first aggregation run.
5. If a field can be `null` because ClickHouse is optional, show a distinguishable state (see `SessionMetricsTrendChart`'s "TTFMA unavailable (ClickHouse offline)" note).

---

## 7. Recommendation Engine Integration

**File:** [src/app/api/videos/recommendations/route.ts](../src/app/api/videos/recommendations/route.ts)

Fetches the caller's `UserContentMetrics` alongside subscriptions/watch history. When a metrics row exists:

- **Category weighting** — top 3 categories are taken from `categoryAffinity30d` (highest affinity first) instead of a raw watch-history count.
- **Discovery scaling** — Pool 4 (global trending / cold-start fallback) size scales inversely with `discoveryRate30d`: insular users (`< 0.3`) get a bigger discovery pool (35), users who already explore (`> 0.6`) get a smaller one (10).
- **Diversity cap** — when `contentDiversityScore30d < 0.3`, no single category may exceed 50% of the final result set (filter-bubble guard), applied after ranking/sorting, before pagination.
- **Cold start** — if no `UserContentMetrics` row exists yet (new user, or aggregation hasn't run), the original logic (subscription-based categories) is used unchanged.

If you add a new metric that should influence recommendations, follow this pattern: fetch it alongside the existing `Promise.all`, default to a neutral value when the row doesn't exist, and gate behavior changes behind that neutral default so cold-start users are unaffected.

---

## 8. Testing & Verification

### 8.1 No Docker needed

```bash
npx tsc --noEmit                                          # type-check
node --check scripts/aggregate-*.mjs                      # script syntax
npx prisma validate                                       # schema validity
node scripts/aggregate-retention-metrics.mjs --userId=X   # Postgres-only script, runs without ClickHouse
```

### 8.2 Needs ClickHouse

```bash
docker compose -f infra/docker-compose.analytics.yml up -d

node scripts/aggregate-video-analytics.mjs
node scripts/aggregate-user-metrics.mjs --userId=<id>
node scripts/aggregate-retention-metrics.mjs --userId=<id>
node scripts/aggregate-ad-metrics.mjs
```

### 8.3 End-to-end checklist

1. `GET /api/analytics/user/metrics` → 200 with all 9 metric groups populated.
2. `GET /api/analytics/user/metrics?userId=xxx` as non-admin → `403`.
3. `GET /api/videos/recommendations` before vs. after metrics exist → category mix visibly shifts toward affinity.
4. Each `/admin/analytics/*` page loads without crashing when its aggregation script **hasn't** run yet (empty-state check).
5. `/admin/analytics/retention` and `/admin/analytics/content` still render (with a ClickHouse-unavailable note) when ClickHouse is down — these two routes must degrade gracefully, not 500.

---

## 9. Known Gaps / Roadmap

| Item                                               | Status                                                                                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creator RPM                                        | **Blocked** — `VideoScore.rpmCents` is a stub field, always `0`, until a revenue/payment event is added to the pipeline.                                                    |
| Formal `ConversionEvent` type                      | Not created — the project uses the `ExternalLinkClicked` + `ad_id` convention instead (see §2.1). Revisit if conversion tracking needs richer properties than a link click. |
| A/B Testing / Experimentation                      | `experiment_id` / `variant_id` columns exist on `analytics.events` but are unused — no experiment assignment framework yet.                                                 |
| User Acquisition tracking (UTM, referral, channel) | Not implemented — see `docs/ANALYTICS_GAP_ANALYSIS.md` for the original gap analysis (predates this system, still accurate for this area).                                  |

---

## 10. Common Pitfalls (read before extending)

- **Don't hardcode event names or thresholds.** Always import from `EVENTS` / `THRESHOLDS` in `analytics-events.ts`.
- **Don't query ClickHouse per-user in a loop.** Fetch once for all users/sessions, group in Node.js (see every script in `scripts/`).
- **Don't forget `session_id` in ClickHouse GROUP BY** when computing anything session-scoped (creator loyalty, session-level interaction counts) — grouping by `(user_id, content_id)` alone silently collapses multiple watch sessions of the same video into one row.
- **`queryClickHouse` swallows errors by design.** If a dashboard shows unexpectedly empty data, check the server logs for `[ClickHouse query failed]` before assuming the query itself is wrong.
- **Avoid multi-line ternaries directly inside a `NextResponse.json({...})` object literal.** This codebase has hit repeated Prettier-related build corruption on exactly this pattern — extract the ternary to a `const` above the `return` instead (see `resurrectionRate` in `retention/route.ts` for the safe pattern).
- **`prisma db push` vs `migrate dev`:** this project's local dev DB was bootstrapped with `db push`, so `prisma migrate dev` will report drift. Use `npx prisma db push` for schema changes in this repo unless you're intentionally introducing a real migration history.
- **Numeric separators (`120_000`) and BigInt literals (`0n`) require ES2020+/ES2021+.** `tsconfig.json` targets `es2015` — use `120000` and compare `Number(x) > 0` instead.

---

## 11. File Index

```
prisma/schema.prisma                                   UserContentMetrics, UserEngagementMetrics (+5 fields),
                                                         VideoScore (+2 fields), AdCampaignMetrics

infra/clickhouse/                                       ClickHouse schema (events table, Kafka source, MV)
infra/docker-compose.analytics.yml                      Local ClickHouse + Kafka stack

src/lib/analytics-events.ts                             Event names, thresholds, property schemas (source of truth)
src/lib/event-tracker.ts                                Client-side event batching + session lifecycle
src/lib/event-producer.ts                               Server-side Kafka producer
src/lib/clickhouse.ts                                   ClickHouse client singleton + queryClickHouse() helper
src/lib/analytics/queries.ts                            Legacy DAU/WAU/MAU/at-risk query helpers

src/app/api/events/route.ts                             Event ingestion (POST /api/events)
src/app/api/analytics/user/metrics/route.ts             Per-user persona metrics API
src/app/api/analytics/admin/persona/route.ts            Persona dashboard API
src/app/api/analytics/admin/content/route.ts            Content performance dashboard API
src/app/api/analytics/admin/retention/route.ts          Retention & churn dashboard API
src/app/api/analytics/admin/creator/route.ts            Creator earnings dashboard API
src/app/api/analytics/admin/advertiser/route.ts         Advertiser performance dashboard API
src/app/api/analytics/engagement/route.ts               Legacy engagement dashboard API
src/app/api/videos/recommendations/route.ts             Recommendation engine (consumes UserContentMetrics)

src/app/admin/analytics/*/page.tsx                      6 admin dashboards
src/app/admin/components/analytics/*/                   Dashboard chart/table components

scripts/aggregate-video-analytics.mjs                   Daily: VideoDailyAnalytics, VideoStats, VideoScore
scripts/aggregate-user-metrics.mjs                      Daily: UserContentMetrics (9 persona metrics)
scripts/aggregate-retention-metrics.mjs                 Daily: UserEngagementMetrics (retention fields)
scripts/aggregate-ad-metrics.mjs                        Daily: AdCampaignMetrics

ecosystem.config.js                                     PM2 cron schedule for all 4 aggregation scripts
```
