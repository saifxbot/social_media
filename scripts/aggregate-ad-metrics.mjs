import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
import { createClient } from '@clickhouse/client';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const ch = createClient({
  url: process.env.CLICKHOUSE_HOST ?? 'http://localhost:8123',
  username: process.env.CLICKHOUSE_USER ?? 'default',
  password: process.env.CLICKHOUSE_PASSWORD ?? '',
  database: 'analytics',
});

const targetCampaignId = process.argv.find((a) => a.startsWith('--campaignId='))?.split('=')[1]
  ? parseInt(process.argv.find((a) => a.startsWith('--campaignId=')).split('=')[1])
  : null;

console.log(`📊 aggregate-ad-metrics  ${new Date().toISOString()}`);

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

// ── ClickHouse queries ────────────────────────────────────────────────────────

async function queryAdViewability(campaignIds) {
  const idList = campaignIds.join(',');
  const rs = await ch.query({
    query: `
      SELECT
        ad_id,
        -- Dedup by (session_id, ad_id, exposure_number): a single ad impression can fire
        -- BOTH 'AdProgressReached' (milestone >= 50) AND 'AdCompleted'. Counting rows
        -- (countIf) double-counts that one impression as two "viewable" hits, which can
        -- push viewabilityRate above 100%. uniqExactIf counts the distinct impression
        -- instead, so one impression can only ever contribute 1, no matter how many of
        -- these events it fired.
        uniqExactIf(
          (session_id, ad_id, JSONExtractInt(properties, 'exposure_number')),
          event_name = 'AdImpression'
        )                                                                         AS total_impressions,
        uniqExactIf(
          (session_id, ad_id, JSONExtractInt(properties, 'exposure_number')),
          event_name = 'AdCompleted'
            OR (event_name = 'AdProgressReached'
                AND JSONExtractFloat(properties, 'milestone') >= 50)
        )                                                                         AS viewable,
        countIf(event_name = 'AdSkipped')                                        AS skipped,
        countIf(event_name = 'AdSkipped'
          AND JSONExtractBool(properties, 'is_skippable')
          OR event_name = 'AdImpression'
          AND JSONExtractBool(properties, 'is_skippable'))                  AS skippable_impressions,
        countIf(event_name = 'AdClicked')                                        AS clicks
      FROM analytics.events
      WHERE event_name IN ('AdImpression','AdCompleted','AdProgressReached','AdSkipped','AdClicked')
        AND ad_id IS NOT NULL
        AND ad_id IN (${idList
          .split(',')
          .map((id) => `'${id}'`)
          .join(',')})
        AND event_date >= today() - 30
      GROUP BY ad_id
    `,
    format: 'JSONEachRow',
  });
  return rs.json();
}

async function queryFrequencyFatigue(campaignIds) {
  const idList = campaignIds.map((id) => `'${id}'`).join(',');
  const rs = await ch.query({
    query: `
      SELECT
        ad_id,
        least(JSONExtractUInt(properties, 'exposure_number'), 5) AS exposure_bucket,
        countIf(event_name = 'AdCompleted')                        AS completed,
        countIf(event_name = 'AdImpression')                       AS impressions
      FROM analytics.events
      WHERE event_name IN ('AdImpression', 'AdCompleted')
        AND ad_id IN (${idList})
        AND event_date >= today() - 30
        AND JSONExtractUInt(properties, 'exposure_number') > 0
      GROUP BY ad_id, exposure_bucket
    `,
    format: 'JSONEachRow',
  });
  return rs.json();
}

async function queryAdLoadImpact() {
  const rs = await ch.query({
    query: `
      SELECT
        has_ad,
        avg(JSONExtractFloat(properties, 'engagement_rate')) AS avg_engagement
      FROM (
        SELECT
          session_id,
          maxIf(1, event_name = 'AdImpression') AS has_ad,
          anyIf(properties, event_name = 'SessionEnded') AS properties
        FROM analytics.events
        WHERE event_name IN ('AdImpression', 'SessionEnded')
          AND event_date >= today() - 30
        GROUP BY session_id
        HAVING properties != ''
      )
      GROUP BY has_ad
    `,
    format: 'JSONEachRow',
  });
  return rs.json();
}

async function queryTimeToConversion(campaignIds) {
  const idList = campaignIds.map((id) => `'${id}'`).join(',');
  const rs = await ch.query({
    query: `
      SELECT
        ad_id,
        count()                                                                AS conversions,
        avg(dateDiff('hour', click_time, conv_time))                           AS avg_hours
      FROM (
        SELECT
          clicks.ad_id,
          clicks.timestamp   AS click_time,
          convs.timestamp    AS conv_time
        FROM (
          SELECT ad_id, user_id, timestamp
          FROM analytics.events
          WHERE event_name = 'AdClicked' AND ad_id IN (${idList})
            AND event_date >= today() - 30
        ) AS clicks
        INNER JOIN (
          SELECT ad_id, user_id, timestamp
          FROM analytics.events
          WHERE event_name = 'ExternalLinkClicked' AND ad_id IS NOT NULL
            AND event_date >= today() - 30
        ) AS convs ON clicks.user_id = convs.user_id
                  AND clicks.ad_id = convs.ad_id
                  AND convs.timestamp > clicks.timestamp
                  AND dateDiff('day', clicks.timestamp, convs.timestamp) <= 7
      )
      GROUP BY ad_id
    `,
    format: 'JSONEachRow',
  });
  return rs.json();
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  const t0 = Date.now();

  // Fetch campaigns (active or recently ended)
  const campaigns = await prisma.adCampaign.findMany({
    where: {
      ...(targetCampaignId ? { id: targetCampaignId } : {}),
      status: { in: ['ACTIVE', 'PAUSED', 'COMPLETED'] },
    },
    select: { id: true, targetSegments: true },
  });

  if (!campaigns.length) {
    console.log('   No active campaigns found.');
    await ch.close();
    await prisma.$disconnect();
    return;
  }

  const campaignIds = campaigns.map((c) => c.id);
  const campaignSegments = Object.fromEntries(campaigns.map((c) => [c.id, c.targetSegments]));
  console.log(`   Campaigns to process: ${campaignIds.length}`);

  // ── ClickHouse queries in parallel ────────────────────────────────────────
  console.log('⏳ Querying ClickHouse…');
  const [viewabilityRows, fatigueRows, loadImpactRows, conversionRows] = await Promise.all([
    queryAdViewability(campaignIds),
    queryFrequencyFatigue(campaignIds),
    queryAdLoadImpact(),
    queryTimeToConversion(campaignIds),
  ]);

  // Ad load impact: avg engagement with ads minus without ads
  const loadByHasAd = {};
  for (const r of loadImpactRows) {
    loadByHasAd[r.has_ad] = Number(r.avg_engagement);
  }
  const adLoadImpact = round3((loadByHasAd[1] ?? 0) - (loadByHasAd[0] ?? 0));

  // Index ClickHouse results by ad_id (= campaign id as string in events)
  const viewByAdId = {};
  for (const r of viewabilityRows) viewByAdId[r.ad_id] = r;

  const fatigueByAdId = {};
  for (const r of fatigueRows) {
    const key = r.ad_id;
    if (!fatigueByAdId[key]) fatigueByAdId[key] = {};
    fatigueByAdId[key][r.exposure_bucket] = {
      completed: Number(r.completed),
      impressions: Number(r.impressions),
    };
  }

  const convByAdId = {};
  for (const r of conversionRows) convByAdId[r.ad_id] = r;

  // ── Audience segment match from Postgres ─────────────────────────────────
  const impressionUsers = await prisma.adImpression.findMany({
    where: { campaignId: { in: campaignIds }, userId: { not: null } },
    select: { campaignId: true, userId: true },
  });
  const userIds = [...new Set(impressionUsers.map((i) => i.userId).filter(Boolean))];
  const userSegments = await prisma.userSegment.findMany({
    where: { userId: { in: userIds } },
    select: { userId: true, segmentType: true },
  });
  const segmentByUser = Object.fromEntries(userSegments.map((s) => [s.userId, s.segmentType]));

  // Compute match rate per campaign
  const matchByCampaign = {};
  for (const imp of impressionUsers) {
    if (!imp.userId) continue;
    const key = imp.campaignId;
    if (!matchByCampaign[key]) matchByCampaign[key] = { matched: 0, total: 0 };
    matchByCampaign[key].total++;
    const seg = segmentByUser[imp.userId];
    const targets = campaignSegments[key] ?? [];
    if (seg && targets.includes(seg)) matchByCampaign[key].matched++;
  }

  // ── Compute frequency fatigue score per campaign ──────────────────────────
  // Score = completion rate drop from exposure bucket 1 to 5 (0 = no fatigue, 1 = full drop)
  function fatigueScore(data) {
    const rate = (bucket) => {
      const d = data[bucket];
      if (!d || !d.impressions) return null;
      return d.completed / d.impressions;
    };
    const r1 = rate(1);
    const r5 = rate(5);
    if (r1 === null || r5 === null || r1 === 0) return 0;
    return round3(Math.max(0, (r1 - r5) / r1)); // 0 = no fatigue, 1 = complete drop
  }

  // ── Upsert AdCampaignMetrics ──────────────────────────────────────────────
  const ops = [];
  for (const campaignId of campaignIds) {
    const adIdStr = String(campaignId);
    const v = viewByAdId[adIdStr] ?? {};
    const conv = convByAdId[adIdStr] ?? {};
    const match = matchByCampaign[campaignId] ?? { matched: 0, total: 0 };

    const impressions = Number(v.total_impressions ?? 0);
    const viewable = Number(v.viewable ?? 0);
    const clicks = Number(v.clicks ?? 0);
    const skipped = Number(v.skipped ?? 0);
    const skippable = Number(v.skippable_impressions ?? 0);

    const rawViewabilityRate = impressions > 0 ? viewable / impressions : 0;
    if (rawViewabilityRate > 1) {
      // Should not happen post-dedup; kept as a safety net + anomaly signal so a
      // future edge case surfaces as a log line instead of a silent bad number.
      console.warn(
        `⚠️  Anomaly: campaign ${campaignId} viewable(${viewable}) > impressions(${impressions}) after dedup — investigate event data.`,
      );
    }

    const metrics = {
      impressions,
      viewableImpressions: viewable,
      // Invariant: a rate can never exceed 100%, regardless of upstream event anomalies.
      viewabilityRate: round3(Math.min(1, rawViewabilityRate)),
      clicks,
      interactionRate: viewable > 0 ? round3(clicks / viewable) : 0,
      skipRate: skippable > 0 ? round3(skipped / skippable) : 0,
      frequencyFatigueScore: fatigueScore(fatigueByAdId[adIdStr] ?? {}),
      audienceSegmentMatchRate: match.total > 0 ? round3(match.matched / match.total) : 0,
      adLoadImpact,
      conversions: Number(conv.conversions ?? 0),
      avgTimeToConversionHours: round3(Number(conv.avg_hours ?? 0)),
    };

    ops.push(
      prisma.adCampaignMetrics.upsert({
        where: { campaignId_date: { campaignId, date: TODAY } },
        create: { campaignId, date: TODAY, ...metrics },
        update: metrics,
      }),
    );
  }

  if (ops.length) await prisma.$transaction(ops);

  await ch.close();
  await prisma.$disconnect();

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n🎉 Done in ${elapsed}s — ${ops.length} campaigns updated.`);
}

run().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
