# Event Pipeline: Next.js → Kafka → ClickHouse

## Architecture

Next.js → Kafka → ClickHouse (Kafka Engine) → Materialized View → MergeTree

## Local Setup

Docker compose contains everything to set up: kafka, metabase, clickhouse, etc.

For a laptop/local dev stack (recommended — also brings up Postgres + Redis
and points Kafka's host listener at `localhost` instead of the remote
`amanah-dev.duckdns.org` box), use the npm scripts instead of calling this
file directly:

```bash
npm run docker:up     # starts postgres, redis, qdrant, kafka, clickhouse, etc.
npm run docker:down
npm run docker:logs
```

That runs:

```bash
docker compose -f infra/docker-compose.app.yml -f infra/docker-compose.analytics.yml -f infra/docker-compose.local.yml up -d
```

If you run `docker-compose.analytics.yml` on its own (e.g. on the shared
remote dev box), Kafka's `PLAINTEXT_HOST` listener advertises
`amanah-dev.duckdns.org:29092`, which is only reachable from that box —
that's why local dev needs `docker-compose.local.yml` layered on top to
override it to `localhost:29092`.

## Deploy Note:

- To manage clickhouse,kakfa,kafka-ui, metabase all will be ran by docker-compose file. any change must be done in that docker compose file.

## Important Notes for making any changes:

- topics.sh contains qurery to create topic in kafka. if you modify it make sure you use it.
- infra/clickhouse folder contains migration files. what ever change you make in clickhouse schema those schema must represent those. add new file for alter query or whatever.
- docker-compose.analytics app must be updated for any change related to docker instance settings like for kafka, kafka-ui etc

## UI

Follow ports from infra/.env

Kafka UI: http://localhost:8080/
Clickhosue UI: http://localhost:8123/
Metabase UI: http://localhost:3003/

## Structure

./clickhouse folder contains all the clickhouse schema files. dont modify any file. add new one. ran on startup of docker.
kafka/topics.sh will create the topic.

## Tables:

Kafka topic (events) → message queue

Clickhouse:
events_kafka (ClickHouse Kafka table) → reader
events (MergeTree) → storage
events_mv (materialized view) → pipe

Your App → Kafka → ClickHouse reader → ClickHouse storage

## Docker commands

START Infra
docker compose -f infra/docker-compose.analytics.yml up -d

STOP Infra
docker compose -f infra/docker-compose.analytics.yml down

Restart:
docker compose -f infra/docker-compose.analytics.yml restart

Full RESET **_ DONT RUN IN PRODUCTION _**
docker compose -f infra/docker-compose.analytics.yml down -v --remove-orphans

### Flow Diagram

```
example:
ActionButtons / VideoPlayer component
  │
  ├── useEngagementTracking  (like, comment, follow, share, subscribe)
  ├── useVideoAnalytics      (play, progress, skip, abandon)
  │
  └── both call → trackEvent() from event-tracker.ts
                      │
                      │  batches in memory (2s or 10 events)
                      ↓
              fetch POST /api/events
                      │
                      ↓
              route.ts  [zod validate + rate limit]
                      │
                      ↓
              sendEvent() → event-producer.ts
                      │
                      │  batches (1s or 10 events)
                      ↓
              Kafka → ClickHouse (via Kafka Engine SQL)
```

## Business Page Metrics

See [docs/BusinessPageMetrics.md](../docs/BusinessPageMetrics.md) for page insights metrics, events, and local verification.

## Tracking Items:

Video Page -> Track Like

## Navigation Tracking Query:

```
---

### What navigation tracking actually answers

Before implementing, it's worth being concrete about what questions this data answers — since your requirements doc says "if it doesn't drive a decision, don't build it":

**Retention decisions:**
- Which pages do users land on before churning? (exit page in `SessionEnded` + `referrer_page` chain)
- What's the navigation path of Day-7 retained users vs churned users?

**Personalization decisions:**
- Do users who discover content via `SEARCH_RESULTS` have higher watch completion than `HOMEPAGE_FEED`? (This is why `content_source` on video events matters — it's a *join* between navigation and video events)
- Which channels/profiles do users visit before subscribing?

**Feature adoption:**
- Is the videos page being used or do people only land on homepage?
- Are search results actually converting to plays?

The most valuable insight is the **session funnel**: `SessionStarted → PAGE_VIEWED (sequence) → first meaningful action`. This is your TTFMA metric but with path context.

---

SELECT referrer_page, page_name, COUNT(*) as transitions
FROM analytics.events
WHERE event_name = 'PageViewed'
GROUP BY referrer_page, page_name
ORDER BY transitions DESC
```
