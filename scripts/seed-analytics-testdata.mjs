/**
 * seed-analytics-testdata.mjs
 *
 * Generates one realistic, end-to-end analytics trail for a REAL user against a
 * REAL video and a REAL ad campaign — the same shape the app produces when someone
 * actually watches a video and an ad plays — so the four aggregate-*.mjs scripts
 * have something real to compute against.
 *
 * Writes to two places, matching how the app actually works:
 *   - Postgres directly (VideoView/VideoLike/VideoComment/WatchHistory, AdImpression,
 *     UserSegment) — the tables aggregate-video-analytics.mjs and the ad audience-match
 *     query read straight from.
 *   - ClickHouse via POST /api/events (same endpoint the browser uses) — the video/ad
 *     funnel events aggregate-user-metrics.mjs and aggregate-ad-metrics.mjs read.
 *
 * Requires the dev server running (npm run dev) so /api/events is reachable.
 *
 * Usage:
 *   node scripts/seed-analytics-testdata.mjs --userId=<real Postgres user id> [--videoId=1] [--campaignId=1]
 */
import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { createClient } from '@clickhouse/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const ch = createClient({
  url: process.env.CLICKHOUSE_HOST ?? 'http://localhost:8123',
  username: process.env.CLICKHOUSE_USER ?? 'default',
  password: process.env.CLICKHOUSE_PASSWORD ?? '',
  database: 'analytics',
});

const API_BASE = process.env.API_BASE ?? 'http://localhost:3000';

const arg = (name, fallback) => {
  const v = process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  return v ?? fallback;
};

const userId = arg('userId', null);
const videoId = Number(arg('videoId', 1));
const campaignId = Number(arg('campaignId', 1));

if (!userId) {
  console.error('Usage: node scripts/seed-analytics-testdata.mjs --userId=<real Postgres user id>');
  process.exit(1);
}

const sessionId = `qa-${Date.now()}`;
const nowIso = () => new Date().toISOString();

async function postEvent(evt) {
  const res = await fetch(`${API_BASE}/api/events`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(evt),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${evt.event_name} rejected (${res.status}): ${body}`);
  }
}

async function waitForClickHouse(minCount, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const rs = await ch.query({
      query: `SELECT count() AS c FROM analytics.events WHERE session_id = {sid:String}`,
      query_params: { sid: sessionId },
      format: 'JSONEachRow',
    });
    const [{ c }] = await rs.json();
    if (Number(c) >= minCount) return Number(c);
    await new Promise((r) => setTimeout(r, 1000));
  }
  return -1;
}

async function run() {
  console.log(`📊 seed-analytics-testdata — user=${userId} video=${videoId} campaign=${campaignId} session=${sessionId}`);

  const [user, video, campaign] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.video.findUnique({ where: { id: videoId } }),
    prisma.adCampaign.findUnique({ where: { id: campaignId } }),
  ]);
  if (!user) throw new Error(`No Postgres user with id "${userId}". Pick a real one from \`prisma.user\`.`);
  if (!video) throw new Error(`No video with id ${videoId}.`);
  const creative = campaign ? await prisma.adCreative.findFirst({ where: { campaignId } }) : null;

  const creatorId = String(video.channelId ?? 'unknown-creator');
  const eventBase = {
    user_id: userId,
    session_id: sessionId,
    content_id: String(videoId),
    creator_id: creatorId,
    device_type: 'desktop',
    platform: 'web',
  };

  // ── 1. Postgres: content-performance tables (aggregate-video-analytics.mjs) ────
  console.log('⏳ Writing Postgres content rows (view, like, comment, watch progress)…');
  await prisma.videoView.upsert({
    where: { videoId_userId: { videoId, userId } },
    update: { createdAt: new Date() },
    create: { videoId, userId },
  });
  await prisma.videoLike.upsert({
    where: { videoId_userId: { videoId, userId } },
    update: { createdAt: new Date() },
    create: { videoId, userId },
  });
  await prisma.videoComment.create({
    data: { videoId, userId, content: '[QA] seeded by seed-analytics-testdata.mjs — safe to delete' },
  });
  const watchedSec = Math.round(video.duration * 0.85);
  await prisma.watchHistory.upsert({
    where: { userId_videoId: { userId, videoId } },
    update: { progress: watchedSec, lastWatchedAt: new Date(), completed: false },
    create: { userId, videoId, progress: watchedSec },
  });

  // ── 2. Postgres: ad targeting tables (audience segment match) ──────────────────
  let segmentType = null;
  if (campaign && creative) {
    console.log('⏳ Writing Postgres ad-targeting rows (segment, impression)…');
    segmentType = 'INTERACTIVE_CONSUMER';
    await prisma.userSegment.upsert({
      where: { userId },
      update: { segmentType, updatedAt: new Date() },
      create: { userId, segmentType, updatedAt: new Date() },
    });
    await prisma.adImpression.create({
      data: { campaignId, creativeId: creative.id, userId, ipHash: 'qa-test', placement: 'preroll', pageUrl: '/qa-test' },
    });
    if (!campaign.targetSegments.includes(segmentType)) {
      await prisma.adCampaign.update({
        where: { id: campaignId },
        data: { targetSegments: { push: segmentType } },
      });
      console.log(`   ↳ campaign ${campaignId} had no target segments — added "${segmentType}" so match-rate isn't trivially 0`);
    }
  } else {
    console.log(`   ↳ skipping ad-targeting rows — campaign ${campaignId} or its creative doesn't exist`);
  }

  // ── 3. ClickHouse via /api/events: video watch + interaction funnel ────────────
  console.log('⏳ Posting video + interaction events to /api/events…');
  await postEvent({
    ...eventBase,
    event_name: 'VideoPlayStarted',
    timestamp: nowIso(),
    properties: JSON.stringify({
      video_duration_sec: video.duration,
      watched_sec: 0,
      completion_percent: 0,
      content_category: video.category,
      is_creator_followed: true,
      content_source: 'videos_page',
    }),
  });
  await postEvent({
    ...eventBase,
    event_name: 'VideoProgressReached',
    timestamp: nowIso(),
    properties: JSON.stringify({
      video_duration_sec: video.duration,
      watched_sec: Math.round(video.duration * 0.5),
      completion_percent: 50,
      content_category: video.category,
      milestone: 50,
    }),
  });
  await postEvent({
    ...eventBase,
    event_name: 'VideoProgressReached',
    timestamp: nowIso(),
    properties: JSON.stringify({
      video_duration_sec: video.duration,
      watched_sec: watchedSec,
      completion_percent: 85,
      content_category: video.category,
      milestone: 75,
    }),
  });
  await postEvent({
    ...eventBase,
    event_name: 'LikeAdded',
    timestamp: nowIso(),
    properties: JSON.stringify({ object_type: 'video', object_id: String(videoId), content_source: 'videos_page', creator_id: creatorId }),
  });
  await postEvent({
    ...eventBase,
    event_name: 'CommentSubmitted',
    timestamp: nowIso(),
    properties: JSON.stringify({
      object_type: 'video',
      object_id: String(videoId),
      content_source: 'videos_page',
      creator_id: creatorId,
      has_reply_to: false,
      char_count: 40,
    }),
  });
  await postEvent({
    ...eventBase,
    event_name: 'ShareInitiated',
    timestamp: nowIso(),
    properties: JSON.stringify({
      object_type: 'video',
      object_id: String(videoId),
      content_source: 'videos_page',
      creator_id: creatorId,
      share_method: 'copy_link',
    }),
  });
  await postEvent({
    ...eventBase,
    content_id: null,
    creator_id: null,
    event_name: 'SessionEnded',
    timestamp: nowIso(),
    properties: JSON.stringify({
      duration_sec: 420,
      active_duration_sec: 360,
      pause_count: 1,
      time_to_first_action_sec: 6,
      content_count_seen: 3,
      content_count_engaged: 3,
      engagement_rate: 1,
      exit_type: 'navigation_away',
    }),
  });

  let expectedEvents = 7;

  // ── 4. ClickHouse via /api/events: ad funnel ────────────────────────────────────
  if (campaign && creative) {
    console.log('⏳ Posting ad events to /api/events…');
    const adBase = { user_id: userId, session_id: sessionId, ad_id: String(campaignId), device_type: 'desktop', platform: 'web' };
    await postEvent({
      ...adBase,
      event_name: 'AdImpression',
      timestamp: nowIso(),
      properties: JSON.stringify({ ad_duration_sec: 15, watched_sec: 0, exposure_number: 1, ad_format: 'preroll', is_skippable: true }),
    });
    await postEvent({
      ...adBase,
      event_name: 'AdProgressReached',
      timestamp: nowIso(),
      properties: JSON.stringify({ ad_duration_sec: 15, watched_sec: 8, exposure_number: 1, milestone: 50 }),
    });
    await postEvent({
      ...adBase,
      event_name: 'AdCompleted',
      timestamp: nowIso(),
      properties: JSON.stringify({ ad_duration_sec: 15, watched_sec: 15, exposure_number: 1 }),
    });
    await postEvent({
      ...adBase,
      event_name: 'AdClicked',
      timestamp: nowIso(),
      properties: JSON.stringify({ ad_id: String(campaignId), click_type: 'cta' }),
    });
    await postEvent({
      ...eventBase,
      content_id: null,
      creator_id: null,
      ad_id: String(campaignId),
      event_name: 'ExternalLinkClicked',
      timestamp: nowIso(),
      properties: JSON.stringify({ url: 'https://example.com', link_context: 'ad_cta' }),
    });
    expectedEvents += 5;
  } else {
    console.log('   ↳ skipping ad funnel — no campaign/creative to attach it to');
  }

  console.log(`⏳ Waiting for ${expectedEvents} events to land in ClickHouse (Kafka has a little lag)…`);
  const seen = await waitForClickHouse(expectedEvents);
  if (seen === expectedEvents) console.log(`✅ ${seen}/${expectedEvents} events confirmed in ClickHouse.`);
  else console.log(`⚠️  Only saw ${seen}/${expectedEvents} events after 15s — they may still be in flight. Re-run the aggregate scripts in a moment if numbers look short.`);

  await ch.close();
  await prisma.$disconnect();

  console.log('\n🎉 Seed complete. Now run:');
  console.log(`   node scripts/aggregate-user-metrics.mjs --userId=${userId}`);
  console.log('   node scripts/aggregate-video-analytics.mjs');
  if (campaign) console.log(`   node scripts/aggregate-ad-metrics.mjs --campaignId=${campaignId}`);
  console.log('   node scripts/aggregate-retention-metrics.mjs');
}

run().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
