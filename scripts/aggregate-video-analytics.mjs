import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// -------------------------
const argDate = process.argv[2];
// A nightly run at 02:00 must aggregate the last *complete* UTC day.
const targetDate = argDate ? new Date(argDate) : new Date(Date.now() - 24 * 60 * 60 * 1000);

// Normalize to UTC so the partition boundary is independent of server timezone.
const start = new Date(targetDate);
start.setUTCHours(0, 0, 0, 0);

const end = new Date(targetDate);
end.setUTCHours(23, 59, 59, 999);
const dataThrough = new Date(start.getTime() + 24 * 60 * 60 * 1000);

console.log(`📊 Running analytics for date: ${start.toISOString().slice(0, 10)}`);

// -------------------------
async function run() {
  /* ============================================================
     1. DAILY ANALYTICS (snapshot for the given day)
     ============================================================ */

  const dailyViews = await prisma.videoView.groupBy({
    by: ['videoId'],
    where: { createdAt: { gte: start, lte: end } },
    _count: { videoId: true },
  });

  const dailyLikes = await prisma.videoLike.groupBy({
    by: ['videoId'],
    where: { createdAt: { gte: start, lte: end } },
    _count: { videoId: true },
  });

  const dailyComments = await prisma.videoComment.groupBy({
    by: ['videoId'],
    where: { createdAt: { gte: start, lte: end } },
    _count: { videoId: true },
  });

  const dailyWatch = await prisma.watchHistory.groupBy({
    by: ['videoId'],
    where: { lastWatchedAt: { gte: start, lte: end } },
    _sum: { progress: true },
  });

  const dailyMap = new Map();

  function ensure(videoId) {
    if (!dailyMap.has(videoId)) {
      dailyMap.set(videoId, { views: 0, likes: 0, comments: 0, watchTime: 0 });
    }
    return dailyMap.get(videoId);
  }

  dailyViews.forEach((v) => (ensure(v.videoId).views = v._count.videoId));
  dailyLikes.forEach((v) => (ensure(v.videoId).likes = v._count.videoId));
  dailyComments.forEach((v) => (ensure(v.videoId).comments = v._count.videoId));
  dailyWatch.forEach((v) => (ensure(v.videoId).watchTime = v._sum.progress ?? 0));

  const dailyOps = [];

  for (const [videoId, data] of dailyMap.entries()) {
    dailyOps.push(
      prisma.videoDailyAnalytics.upsert({
        where: { videoId_date: { videoId, date: start } },
        create: {
          videoId,
          date: start,
          views: data.views,
          likes: data.likes,
          comments: data.comments,
          watchTime: data.watchTime,
        },
        update: {
          views: data.views,
          likes: data.likes,
          comments: data.comments,
          watchTime: data.watchTime,
        },
      }),
    );
  }

  await prisma.$transaction(dailyOps);
  console.log(`✅ Daily analytics updated (${dailyOps.length} videos)`);

  /* ============================================================
     2. LIFETIME VIDEO STATS (always derived from source tables)
     ============================================================ */

  const lifetimeViews = await prisma.videoView.groupBy({
    by: ['videoId'],
    _count: { videoId: true },
  });

  const lifetimeLikes = await prisma.videoLike.groupBy({
    by: ['videoId'],
    _count: { videoId: true },
  });

  const lifetimeComments = await prisma.videoComment.groupBy({
    by: ['videoId'],
    _count: { videoId: true },
  });

  const lifetimeWatch = await prisma.watchHistory.groupBy({
    by: ['videoId'],
    _sum: { progress: true },
  });

  const lifetimeMap = new Map();

  function ensureLifetime(videoId) {
    if (!lifetimeMap.has(videoId)) {
      lifetimeMap.set(videoId, {
        views: 0,
        likes: 0,
        comments: 0,
        watchTime: 0,
      });
    }
    return lifetimeMap.get(videoId);
  }

  lifetimeViews.forEach((v) => (ensureLifetime(v.videoId).views = v._count.videoId));
  lifetimeLikes.forEach((v) => (ensureLifetime(v.videoId).likes = v._count.videoId));
  lifetimeComments.forEach((v) => (ensureLifetime(v.videoId).comments = v._count.videoId));
  lifetimeWatch.forEach((v) => (ensureLifetime(v.videoId).watchTime = v._sum.progress ?? 0));

  const lifetimeOps = [];

  for (const [videoId, totals] of lifetimeMap.entries()) {
    lifetimeOps.push(
      prisma.videoStats.upsert({
        where: { videoId },
        create: {
          videoId,
          views: totals.views,
          likes: totals.likes,
          comments: totals.comments,
        },
        update: {
          views: totals.views,
          likes: totals.likes,
          comments: totals.comments,
        },
      }),
    );
  }

  await prisma.$transaction(lifetimeOps);
  console.log(`✅ Lifetime stats refreshed (${lifetimeOps.length} videos)`);

  /* ============================================================
     3. VIDEO SCORES (trending + engagement + completion metrics)
     ============================================================ */

  // 1.1 — Fetch video durations
  const videos = await prisma.video.findMany({
    select: { id: true, duration: true },
  });
  const durationMap = new Map(videos.map((v) => [v.id, v.duration ?? 0]));

  // 1.2 — 7-day rolling metrics from VideoDailyAnalytics
  const sevenDaysAgo = new Date(start);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const rolling7d = await prisma.videoDailyAnalytics.groupBy({
    by: ['videoId'],
    where: { date: { gte: sevenDaysAgo, lte: end } },
    _sum: { views: true, likes: true, comments: true, watchTime: true },
  });

  const rolling7dMap = new Map();
  rolling7d.forEach((r) => {
    rolling7dMap.set(r.videoId, {
      views7d: r._sum.views ?? 0,
      likes7d: r._sum.likes ?? 0,
      comments7d: r._sum.comments ?? 0,
      watchTime7d: r._sum.watchTime ?? 0,
    });
  });

  // 1.3 — Compute and upsert VideoScore rows
  const scoreOps = [];
  // Refresh existing score rows too: otherwise videos with no recent activity
  // retain obsolete scores indefinitely.
  const existingScores = await prisma.videoScore.findMany({
    select: { videoId: true },
  });
  const allVideoIds = new Set([
    ...lifetimeMap.keys(),
    ...rolling7dMap.keys(),
    ...existingScores.map((score) => score.videoId),
  ]);

  for (const videoId of allVideoIds) {
    const lifetime = lifetimeMap.get(videoId) ?? {
      views: 0,
      likes: 0,
      comments: 0,
    };
    const rolling = rolling7dMap.get(videoId) ?? {
      views7d: 0,
      likes7d: 0,
      comments7d: 0,
      watchTime7d: 0,
    };
    const duration = durationMap.get(videoId) ?? 0;

    const { views7d, likes7d, comments7d, watchTime7d } = rolling;

    // avgCompletionRate: average progress per view divided by duration (clamped 0–1)
    const avgProgressPerView = views7d > 0 ? watchTime7d / views7d : 0;
    const avgCompletionRate = duration > 0 ? Math.min(avgProgressPerView / duration, 1) : 0;

    // engagementRate: (likes + comments) / max(views, 1), clamped 0–1
    const engagementRate = Math.min((likes7d + comments7d) / Math.max(views7d, 1), 1);

    // viewVelocity: fraction of lifetime views earned in last 7 days (safe for new videos)
    const viewVelocity = views7d / Math.max(lifetime.views, views7d + 1);

    // trendingScore: weighted composite (raw counts + completion bonus)
    const trendingScore = views7d * 0.4 + likes7d * 0.3 + comments7d * 0.2 + avgCompletionRate * 100 * 0.1;

    // attentionScore: combined watch depth + engagement quality, 0–1
    const attentionScore = Math.min(1, avgCompletionRate * 0.6 + engagementRate * 0.4);

    scoreOps.push(
      prisma.videoScore.upsert({
        where: { videoId },
        create: {
          videoId,
          trendingScore,
          engagementRate,
          avgCompletionRate,
          viewVelocity,
          attentionScore,
        },
        update: {
          trendingScore,
          engagementRate,
          avgCompletionRate,
          viewVelocity,
          attentionScore,
        },
      }),
    );
  }

  await prisma.$transaction(scoreOps);
  console.log(`✅ Video scores computed (${scoreOps.length} videos)`);
}

// -------------------------
run()
  .then(async () => {
    await prisma.analyticsJobCompletion.upsert({
      where: { jobKey_dataThrough: { jobKey: 'video_analytics', dataThrough } },
      create: { jobKey: 'video_analytics', dataThrough },
      update: { completedAt: new Date() },
    });
    await prisma.$disconnect();
    console.log('🎉 Analytics job completed successfully');
  })
  .catch(async (err) => {
    console.error('❌ Analytics job failed:', err);
    await prisma.$disconnect();
    process.exit(1);
  });
