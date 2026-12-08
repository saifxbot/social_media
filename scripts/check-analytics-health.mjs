/**
 * Analytics health check — run this whenever a dashboard "isn't working".
 *
 * Loads env from BOTH .env and .env.local (unlike the aggregation scripts,
 * which only load .env via `import 'dotenv/config'`) so this works no matter
 * which file DATABASE_URL / CLICKHOUSE_HOST live in.
 *
 * Usage:
 *   node scripts/check-analytics-health.mjs
 */
import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const RESET = '\x1b[0m';
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';

function ok(msg) {
  console.log(`${GREEN}✔${RESET} ${msg}`);
}
function fail(msg) {
  console.log(`${RED}✘${RESET} ${msg}`);
}
function warn(msg) {
  console.log(`${YELLOW}⚠${RESET} ${msg}`);
}

console.log('\n=== Analytics Health Check ===\n');

// ── 1. Env vars present? ──────────────────────────────────────────────────
console.log('1. Environment variables');
if (process.env.DATABASE_URL) ok('DATABASE_URL is set');
else fail('DATABASE_URL is NOT set (check .env / .env.local)');

if (process.env.CLICKHOUSE_HOST) ok(`CLICKHOUSE_HOST = ${process.env.CLICKHOUSE_HOST}`);
else warn('CLICKHOUSE_HOST is NOT set — user-metrics/retention-TTFMA/content-abandonment/ad-metrics will be unavailable');

if (!process.env.DATABASE_URL) {
  console.log('\nCannot continue without DATABASE_URL. Fix that first.\n');
  process.exit(1);
}

// ── 2. Postgres reachable + admin exists? ─────────────────────────────────
console.log('\n2. Postgres');
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

let dbOk = true;
try {
  await prisma.$queryRaw`SELECT 1`;
  ok('Connected to Postgres');
} catch (e) {
  fail(`Cannot connect to Postgres: ${e.message}`);
  dbOk = false;
}

if (dbOk) {
  const [totalUsers, adminUsers] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'ADMIN' } }),
  ]);
  console.log(`   Total users: ${totalUsers}`);
  if (adminUsers > 0) ok(`${adminUsers} admin user(s) exist — dashboards require role=ADMIN to view`);
  else fail('No ADMIN users exist — every /admin/analytics/* page and API will 403 for everyone');

  // ── 3. Aggregation tables populated? ────────────────────────────────────
  console.log('\n3. Aggregation tables (populated by nightly scripts)');
  const [ucm, uemWithRetention, vsWithAttention, acm, adCampaigns] = await Promise.all([
    prisma.userContentMetrics.count(),
    prisma.userEngagementMetrics.count({ where: { sessionFrequency30d: { gt: 0 } } }),
    prisma.videoScore.count({ where: { attentionScore: { gt: 0 } } }),
    prisma.adCampaignMetrics.count(),
    prisma.adCampaign.count(),
  ]);

  console.log(`   UserContentMetrics rows (Persona dashboard):        ${ucm}`);
  console.log(`   UserEngagementMetrics w/ retention data (Retention): ${uemWithRetention}`);
  console.log(`   VideoScore w/ attentionScore (Content/Creator):      ${vsWithAttention}`);
  console.log(`   AdCampaignMetrics rows (Advertiser):                 ${acm} (of ${adCampaigns} campaigns)`);

  if (ucm === 0) fail('aggregate-user-metrics.mjs has never run successfully — Persona dashboard will be empty');
  else ok('Persona dashboard has data');

  if (uemWithRetention === 0) fail('aggregate-retention-metrics.mjs has never run successfully — Retention dashboard will be mostly empty');
  else ok('Retention dashboard has data');

  if (vsWithAttention === 0) fail('aggregate-video-analytics.mjs has never run (or ran before attentionScore was added) — Creator dashboard will be empty');
  else ok('Content/Creator dashboards have data');

  if (adCampaigns > 0 && acm === 0) fail('aggregate-ad-metrics.mjs has never run — Advertiser dashboard will show campaigns with no metrics');
  else if (adCampaigns === 0) warn('No AdCampaigns exist yet — Advertiser dashboard will be empty (expected, not a bug)');
  else ok('Advertiser dashboard has data');
}

await prisma.$disconnect();

// ── 4. ClickHouse reachable? ───────────────────────────────────────────────
console.log('\n4. ClickHouse');
if (!process.env.CLICKHOUSE_HOST) {
  warn('Skipped — CLICKHOUSE_HOST not set');
} else {
  try {
    const { createClient } = await import('@clickhouse/client');
    const ch = createClient({
      url: process.env.CLICKHOUSE_HOST,
      username: process.env.CLICKHOUSE_USER ?? 'default',
      password: process.env.CLICKHOUSE_PASSWORD ?? '',
      database: 'analytics',
    });
    const rs = await ch.query({ query: 'SELECT count() AS c FROM analytics.events', format: 'JSONEachRow' });
    const rows = await rs.json();
    ok(`Connected to ClickHouse — analytics.events has ${rows[0]?.c ?? 0} rows`);
    await ch.close();
  } catch (e) {
    fail(`Cannot reach ClickHouse: ${e.message}`);
    console.log('   -> Retention (TTFMA) and Content (abandonment rate) dashboards degrade gracefully without it.');
    console.log('   -> Persona and Advertiser dashboards will be EMPTY without it (they require ClickHouse to compute).');
  }
}

console.log('\n=== Done ===\n');
