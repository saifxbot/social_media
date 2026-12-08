# Business Page Metrics

Simple reference for how **Business Page Insights** works — what we track, how data flows, and where to look in the codebase.

---

## What this is (and is not)

Business page metrics are **organic engagement** on a page and its posts:

- Page views, post views, follows, likes, comments, shares

They are **not** Ad Center metrics (campaign spend, impressions on ads, etc.). Ad analytics will likely use a separate ClickHouse database later.

The same events are stored in a reusable event pipeline so they can later power **audience segments**, **recommendations**, and **ads** without duplicating data.

---

## Pipeline

```
User action (browser or API)
  → trackEvent() or emitServerAnalyticsEvent()
  → POST /api/events
  → Kafka (topic: events)
  → ClickHouse analytics.events
  → getBusinessPageInsights()
  → Insights UI (/pages/[id]/insights)
```

**Postgres** is used only as a fallback when ClickHouse has no data for a metric.

---

## Metrics & events

| Insight metric        | Event name(s)                                          | When it fires                                                                         | Where                                                            |
| --------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| **Page views**        | `BusinessPageViewed`, `PageViewed`                     | User opens a business page profile                                                    | `useBusinessPageTracking`                                        |
| **Post views**        | `BusinessPagePostViewed`                               | Post is ≥50% visible in viewport (once per session). **Excluded for the page owner.** | `useBusinessPagePostViewTracking` on `BusinessPagePostCard`      |
| **Net follows**       | `BusinessPageFollowAdded`, `BusinessPageFollowRemoved` | User follows / unfollows the page                                                     | `POST /api/business-pages/[id]/follow`                           |
| **Reactions (likes)** | `LikeAdded`, `LikeRemoved`                             | User likes / unlikes a page post                                                      | `BusinessPagePostCard`, feed `Post`, feed `DiscoverPostModal`    |
| **Comments**          | `CommentSubmitted`                                     | User submits a comment on a page post                                                 | `CommentCreate` (via `Comments` on page, feed, and modal)        |
| **Shares**            | `ShareInitiated`                                       | User shares a page post                                                               | `ShareModal` on post surfaces                                    |
| **Post views (feed)** | `BusinessPagePostViewed`                               | Post ≥50% visible in `/feed` or feed post modal                                       | `Post`, `DiscoverPostModal` with `content_source: homepage_feed` |
| **Messages**          | `BusinessPageMessageSent`                              | User sends a message to the page                                                      | _Not wired yet_ — always 0 until messaging emits this event      |

### Page scoping (important)

Engagement on posts must be tied to a business page. Events include:

- `properties.page_id` / `properties.business_page_id`
- `properties.content_source` = `business_page`
- `content_id` = post id (for post-level events) or page id (for follow events)

ClickHouse queries filter by `page_id` **and** `content_id IN (all post ids for that page)`.

---

## Insights UI

Route: **`/pages/[id]/insights`**

| Tab            | What it shows                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Views**      | Total views, engagement summary, net follows; chart; content-type breakdown; followers vs non-followers; top posts |
| **Engagement** | Facebook-style overview: total engagement chart + Reactions / Comments / Shares breakdown                          |
| **Audience**   | Net follows this week, follower vs non-follower split                                                              |
| **Community**  | Community impact (followers, messages) — not earnings                                                              |

**Period options:** Today, 7 / 14 / 28 / 60 / 90 days, This year (URL: `?period=28`)

**Views content tabs:** All views, Posts (URL: `?tab=all|posts`)

### How totals are calculated

- **Views** — count of `BusinessPageViewed` + `BusinessPagePostViewed` (and related `PageViewed`) in the selected period
- **Engagement** — net likes + comments + shares (`LikeAdded − LikeRemoved` + comments + shares)
- **Net follows** — `BusinessPageFollowAdded − BusinessPageFollowRemoved` in the period
- Chart numbers and headline totals use the **same daily trend data** (they should always match)

---

## Local development

### 1. Start analytics stack

```bash
docker compose -f infra/docker-compose.analytics.yml up -d
```

Wait until Kafka is healthy, then start the app:

```bash
npm run dev
```

### 2. Environment (`.env.local`)

```env
KAFKA_BROKERS=localhost:29092
KAFKA_EVENTS_TOPIC=events
CLICKHOUSE_HOST=http://localhost:8123
CLICKHOUSE_USER=
CLICKHOUSE_PASSWORD=********
```

### 3. Generate test events

Browse a business page, scroll posts, like, comment, share, follow/unfollow.

### 4. Verify events in ClickHouse

```bash
curl -s "http://localhost:8123/?user=analytics&password=" \
  --data "SELECT event_name, count() FROM analytics.events GROUP BY event_name ORDER BY count() DESC"
```

Page-scoped engagement sample:

```bash
curl -s "http://localhost:8123/?user=analytics&password=" \
  --data "SELECT event_name, content_id, JSONExtractString(properties, 'page_id') AS page_id
          FROM analytics.events
          WHERE event_name IN ('LikeAdded','BusinessPageFollowAdded','BusinessPagePostViewed')
          LIMIT 20"
```

### 5. UIs

| Tool       | URL                   |
| ---------- | --------------------- |
| Kafka UI   | http://localhost:8080 |
| ClickHouse | http://localhost:8123 |
| Metabase   | http://localhost:3003 |

---

## Key files

| Purpose                                       | Path                                                          |
| --------------------------------------------- | ------------------------------------------------------------- |
| Event names & schema                          | `src/lib/analytics-events.ts`                                 |
| Page scope helpers (ClickHouse WHERE clauses) | `src/lib/analytics/business-page-analytics-scope.ts`          |
| Insights data layer                           | `src/lib/analytics/business-page-insights.ts`                 |
| Insights API                                  | `src/app/api/analytics/business-pages/[id]/insights/route.ts` |
| Views overview panel                          | `src/components/pages/insights/InsightsOverviewPanel.tsx`     |
| Engagement overview panel                     | `src/components/pages/insights/InsightsEngagementPanel.tsx`   |
| Page view tracking                            | `src/hooks/useBusinessPageTracking.ts`                        |
| Post view tracking                            | `src/hooks/useBusinessPagePostViewTracking.ts`                |
| Follow events (server)                        | `src/app/api/business-pages/[id]/follow/route.ts`             |
| Infra / pipeline docs                         | `infra/README-DataAnalytics.md`                               |

---

## Adding a new page metric (checklist)

1. Add event constant + Zod props in `analytics-events.ts`
2. Emit the event from the UI or API route with `page_id` and `content_source`
3. Add scope helper in `business-page-analytics-scope.ts` if needed
4. Add ClickHouse query in `business-page-insights.ts`
5. Expose in Insights UI and document the event in this file

---

## Related docs

- [Data analytics infra](../infra/README-DataAnalytics.md) — Kafka, ClickHouse, Docker
- [Analytics tracking implementation](./ANALYTICS_TRACKING_IMPLEMENTATION.md) — broader platform tracking
