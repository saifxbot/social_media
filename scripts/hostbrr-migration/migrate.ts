/*
 * Merge the HostBrr-scraped YouTube library (yt_ingestion_<date> database) into the Amanah
 * database. Read-only against the source; additive and idempotent against the target: nothing is
 * deleted, existing rows are matched by stable keys and only changed where the source changed.
 *
 *   npm run migrate:hostbrr                       # dry run: plan + pre-flight checks, no writes
 *   npm run migrate:hostbrr -- --apply            # migrate, then verify
 *   npm run migrate:hostbrr:verify                # verification only
 *
 * Options:
 *   --apply                 write to the target (default is a dry run)
 *   --steps a,b             any of users,channels,videos,paths,posts,playlists (default: all)
 *   --creator <id>          limit to a creator (source creators.id or YouTube channel id); repeatable
 *   --source-db <name>      source database on the DATABASE_URL server (default yt_ingestion_20261015)
 *   --batch-size <n>        rows per transaction (default 1000)
 *   --skip-posts            do not create feed posts for new videos
 *   --playback-sample <n>   files to fetch through the app's URLs when checking playback (default 50)
 *   --verify-only           only compare counts and verify
 *
 * Source: HOSTBRR_INGESTION_DATABASE_URL, else DATABASE_URL's server with --source-db.
 * Target: DATABASE_URL. Logs and report.json go to scripts/.cache/hostbrr-migration/<run>/.
 * See docs/HOSTBRR_INGESTION_MIGRATION.md.
 */
import './env';
import { parseArgs } from 'util';
import { STEPS, type Context, type Mappings, type Step } from './context';
import { collectCounts, printCounts } from './counts';
import { advanceSequences, connect, databaseName, maskUrl, SERIAL_TABLES, sequencesBehind, type Db } from './db';
import { Report } from './report';
import { migrateChannels } from './steps/channels';
import { migratePlaylists } from './steps/playlists';
import { migratePosts } from './steps/posts';
import { migrateUsers } from './steps/users';
import { migrateVideos } from './steps/videos';
import { probeSourceSample, storageConfigChecks, verify } from './verify';

const DEFAULT_SOURCE_DB = 'yt_ingestion_20261015';
const LOCK_KEY = 'hostbrr-ingestion-migration';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const { values: args } = parseArgs({
  options: {
    apply: { type: 'boolean', default: false },
    steps: { type: 'string' },
    creator: { type: 'string', multiple: true },
    'source-db': { type: 'string' },
    'batch-size': { type: 'string', default: '1000' },
    'skip-posts': { type: 'boolean', default: false },
    'playback-sample': { type: 'string', default: '50' },
    'verify-only': { type: 'boolean', default: false },
  },
});

function positiveInt(value: string, flag: string, allowZero = false): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < (allowZero ? 0 : 1))
    throw new Error(`${flag} must be a ${allowZero ? 'non-negative' : 'positive'} integer`);
  return n;
}

function parseSteps(value: string | undefined): Set<Step> {
  const steps = new Set<Step>(value ? (value.split(',').map((s) => s.trim()) as Step[]) : STEPS);
  for (const s of steps) if (!STEPS.includes(s)) throw new Error(`Unknown step "${s}" (valid: ${STEPS.join(', ')})`);
  if (args['skip-posts']) steps.delete('posts');
  return steps;
}

function resolveUrls(): { sourceUrl: string; targetUrl: string } {
  const targetUrl = process.env.DATABASE_URL;
  if (!targetUrl) throw new Error('DATABASE_URL is missing (.env)');
  let sourceUrl = process.env.HOSTBRR_INGESTION_DATABASE_URL;
  if (!sourceUrl) {
    const url = new URL(targetUrl);
    url.pathname = `/${args['source-db'] ?? DEFAULT_SOURCE_DB}`;
    sourceUrl = url.toString();
  }
  const s = new URL(sourceUrl);
  const t = new URL(targetUrl);
  if (s.host === t.host && s.pathname === t.pathname) throw new Error('Source and target are the same database');
  return { sourceUrl, targetUrl };
}

async function resolveCreatorScope(source: Db, ids: string[] | undefined): Promise<string[] | null> {
  if (!ids?.length) return null;
  const { rows } = await source.query<{ id: string }>(
    `SELECT id FROM creators WHERE id::text = ANY($1::text[]) OR external_id = ANY($2::text[])`,
    [ids.filter((id) => UUID_RE.test(id)), ids],
  );
  if (!rows.length) throw new Error(`No source creator matches ${ids.join(', ')}`);
  return rows.map((r) => r.id);
}

/** Mapping from what is already linked, for steps run without the users/channels steps. */
async function loadExistingMappings(ctx: Context, maps: Mappings): Promise<void> {
  if (!ctx.steps.has('users')) {
    const { rows } = await ctx.target.query<{ id: string; importSourceId: string }>(
      `SELECT id, "importSourceId" FROM "User" WHERE "importSourceId" IS NOT NULL`,
    );
    for (const r of rows) maps.users.set(r.importSourceId, r.id);
  }
  if (!ctx.steps.has('channels')) {
    const { rows } = await ctx.target.query<{ id: number; importSourceId: string }>(
      `SELECT id, "importSourceId" FROM "Channel" WHERE "importSourceId" IS NOT NULL`,
    );
    for (const r of rows) maps.channels.set(r.importSourceId, r.id);
  }
}

async function main(): Promise<void> {
  const { sourceUrl, targetUrl } = resolveUrls();
  const verifyOnly = Boolean(args['verify-only']);
  const apply = Boolean(args.apply) && !verifyOnly;
  const steps = verifyOnly ? new Set<Step>() : parseSteps(args.steps);
  const playbackSample = positiveInt(args['playback-sample'] ?? '50', '--playback-sample', true);

  console.log(
    `HostBrr ingestion migration — ${
      verifyOnly ? 'verify only' : apply ? 'APPLY' : 'dry run (no writes; add --apply)'
    }`,
  );
  console.log(`  source (read-only): ${maskUrl(sourceUrl)}`);
  console.log(`  target:             ${maskUrl(targetUrl)}`);

  const source = await connect(sourceUrl, { readOnly: true });
  const target = await connect(targetUrl, { readOnly: !apply });
  const report = new Report(apply ? 'apply' : 'dry-run');
  let ok = true;
  try {
    const ctx: Context = {
      source,
      target,
      sourceDb: databaseName(sourceUrl),
      apply,
      steps,
      batchSize: positiveInt(args['batch-size'] ?? '1000', '--batch-size'),
      creatorScope: await resolveCreatorScope(source, args.creator),
      report,
      syncedAt: new Date().toISOString(),
    };
    if (ctx.creatorScope) console.log(`  scope: ${ctx.creatorScope.length} creator(s)`);
    console.log(`  steps: ${[...steps].join(', ') || '(none)'}`);

    if (apply) {
      const { rows } = await target.query<{ locked: boolean }>('SELECT pg_try_advisory_lock(hashtext($1)) AS locked', [
        LOCK_KEY,
      ]);
      if (!rows[0].locked) throw new Error('Another migration run holds the lock on the target database');
    }

    console.log('\nPre-flight');
    const preflight = [
      ...storageConfigChecks(),
      ...(playbackSample ? await probeSourceSample(ctx, playbackSample) : []),
    ];
    for (const c of preflight) console.log(`  ${c.ok ? 'PASS' : c.warnOnly ? 'WARN' : 'FAIL'}  ${c.name}: ${c.detail}`);
    report.sections.preflight = preflight;
    if (apply && preflight.some((c) => !c.ok && !c.warnOnly)) {
      throw new Error('Pre-flight failed: nothing was written. Fix the storage setup above and re-run.');
    }

    // Id sequences behind their table's data make every insert collide with an existing row.
    const behind = await sequencesBehind(target, SERIAL_TABLES);
    for (const b of behind) {
      console.log(`  ${apply ? 'FIXED' : 'WARN '} "${b.table}" id sequence at ${b.sequenceAt}, highest id ${b.maxId}`);
    }
    if (!behind.length) console.log('  PASS  id sequences are ahead of existing ids');
    else if (apply) await advanceSequences(target, behind);
    else console.log('        (--apply moves these sequences up to the highest id first; it never moves one down)');
    report.sections.sequencesBehind = behind;

    const before = await collectCounts(source, target);
    report.sections.countsBefore = before;
    printCounts('Record counts before', before);

    const maps: Mappings = { users: new Map(), channels: new Map(), plannedVideoIds: new Set() };
    if (steps.size) {
      await loadExistingMappings(ctx, maps);
      console.log(`\nMigrating${apply ? '' : ' (dry run: counts are what --apply would do)'}`);
      if (steps.has('users')) await migrateUsers(ctx, maps);
      if (steps.has('channels')) await migrateChannels(ctx, maps);
      if (steps.has('videos') || steps.has('paths')) await migrateVideos(ctx, maps);
      if (steps.has('posts')) await migratePosts(ctx, maps);
      if (steps.has('playlists')) await migratePlaylists(ctx, maps);
    }

    if (apply || verifyOnly) {
      const after = await collectCounts(source, target);
      report.sections.countsAfter = after;
      if (apply) printCounts('Record counts before -> after', before, after);
      ok = await verify(ctx, maps, { playbackSample, expectPosts: !args['skip-posts'] });
    }
    if (report.totalFailed > 0) ok = false;
  } finally {
    const file = await report.close();
    console.log(`\nReport: ${file}`);
    console.log(
      `Failed records (if any): ${report.dir}/failures.jsonl; path updates: ${report.dir}/path-updates.jsonl`,
    );
    await source.end().catch(() => undefined);
    await target.end().catch(() => undefined);
  }
  if (!ok) {
    console.log('\nFinished with failures — see above.');
    process.exitCode = 1;
  } else {
    console.log('\nFinished.');
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  // The app's media health check (imported through fileNameToUrl) may hold timers open.
  .finally(() => setTimeout(() => process.exit(), 100).unref());
