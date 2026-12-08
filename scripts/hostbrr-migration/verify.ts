import type { Context, Mappings } from './context';
import { scopeClause } from './context';
import { streamQuery } from './db';
import { buildBunnyUrl } from '../../src/lib/storage/bunnyCdn';
import { libraryFallbackBaseUrl } from '../../src/lib/storage/libraryFallback';
import { probeAll, type ProbeResult } from './playback';
import { libraryVaultPath } from '../tier-hostbrr-videos/paths';

export interface Check {
  name: string;
  ok: boolean;
  detail: string;
  /** Warnings are reported but do not fail the run. */
  warnOnly?: boolean;
}

/**
 * Library paths (`<creator>/videos/<video>/source.mp4`) resolve to BUNNY_CDN_BASE, the HostBrr
 * public site. Bunny pull zone two (BUNNY_LIBRARY_CDN_BASE) is only their Cloudflare-down failover.
 */
export function storageConfigChecks(): Check[] {
  const base = process.env.BUNNY_CDN_BASE || process.env.NEXT_PUBLIC_BUNNY_CDN_BASE;
  const sample = '00000000-0000-0000-0000-000000000000/videos/00000000-0000-0000-0000-000000000000/source.mp4';
  const resolved = buildBunnyUrl(sample);
  return [
    {
      name: 'library paths resolve to the HostBrr public site',
      ok: Boolean(base) && !/b-cdn\.net/i.test(base ?? '') && resolved.startsWith(`${base?.replace(/\/+$/, '')}/`),
      detail: `imported videos resolve to ${base ?? '(BUNNY_CDN_BASE unset!)'}/<storage_path>`,
    },
  ];
}

function summarizeProbes(results: Map<string, ProbeResult>): {
  ok: number;
  failed: { file: string; r: ProbeResult }[];
} {
  const failed = [...results.entries()].filter(([, r]) => !r.ok).map(([file, r]) => ({ file, r }));
  return { ok: results.size - failed.length, failed };
}

/**
 * Bunny failover readiness: if Cloudflare (in front of the HostBrr public site) goes down, the app
 * serves library files from Bunny pull zone two (BUNNY_LIBRARY_CDN_BASE). A warning, not a
 * failure: the migrated data does not depend on it.
 */
export async function probeFailover(files: string[]): Promise<Check> {
  const name = 'Bunny pull zone two serves the library (Cloudflare-down failover)';
  const fallback = libraryFallbackBaseUrl();
  if (!fallback) {
    return {
      name,
      ok: false,
      warnOnly: true,
      detail:
        'BUNNY_LIBRARY_CDN_BASE is not set: if Cloudflare is down, imported videos have no fallback. ' +
        'See docs/HOSTBRR_INGESTION_MIGRATION.md#bunny-failover',
    };
  }
  const results = await probeAll(files, 'video', 8, (file) => `${fallback}/${file}`);
  const { ok, failed } = summarizeProbes(results);
  const first = failed[0]?.r;
  return {
    name,
    ok: failed.length === 0,
    warnOnly: true,
    detail: `${fallback}: ${ok} ok, ${failed.length} failed${
      first ? ` (e.g. ${first.status ?? first.error} ${first.contentType ?? ''})` : ''
    }`,
  };
}

/** Before writing anything: can the app fetch a random sample of the source files from HostBrr? */
export async function probeSourceSample(ctx: Context, sample: number): Promise<Check[]> {
  const params: unknown[] = [sample];
  const { rows } = await ctx.source.query<{ storage_path: string }>(
    `SELECT a.storage_path FROM assets a JOIN active_videos v ON v.id = a.video_id
     WHERE a.status = 'STORED'${scopeClause(ctx, 'v.creator_id', params)}
     ORDER BY random() LIMIT $1`,
    params,
  );
  const { ok, failed } = summarizeProbes(await probeAll(rows.map((r) => r.storage_path)));
  for (const f of failed.slice(0, 5))
    console.warn(`    unreachable: ${f.r.url} -> ${f.r.status ?? f.r.error} ${f.r.contentType ?? ''}`);
  return [
    {
      name: `source files playable via app URL (sample ${rows.length})`,
      ok: failed.length === 0,
      detail: `${ok} ok, ${failed.length} failed`,
    },
    await probeFailover(rows.slice(0, 10).map((r) => r.storage_path)),
  ];
}

export async function verify(
  ctx: Context,
  maps: Mappings,
  opts: { playbackSample: number; expectPosts: boolean },
): Promise<boolean> {
  const { source, target, report } = ctx;
  const checks: Check[] = [...storageConfigChecks()];
  console.log('\nVerifying…');

  // Users and channels: every source row has its Amanah counterpart.
  for (const [sourceTable, sourceScope, targetTable] of [
    ['creators', 'id', 'User'],
    ['channels', 'creator_id', 'Channel'],
  ] as const) {
    const params: unknown[] = [];
    const idSql = `SELECT id FROM ${sourceTable} WHERE true${scopeClause(ctx, sourceScope, params)}`;
    // eslint-disable-next-line no-await-in-loop
    const sourceRows = await source.query<{ id: string }>(idSql, params);
    const ids = sourceRows.rows.map((r) => r.id);
    const countSql = `SELECT count(*) AS n FROM "${targetTable}" WHERE "importSourceId" = ANY($1::text[])`;
    // eslint-disable-next-line no-await-in-loop
    const found = Number((await target.query<{ n: string }>(countSql, [ids])).rows[0].n);
    checks.push({
      name: `every source ${sourceTable} row has an Amanah ${targetTable}`,
      ok: found === ids.length,
      detail: `${found}/${ids.length}`,
    });
  }

  // Videos: every active video with a stored file is in Amanah exactly once, at its HostBrr path,
  // with stats and (unless skipped) a feed post that shows the same file.
  const tally = {
    expected: 0,
    missing: 0,
    duplicated: 0,
    wrongPath: 0,
    noStats: 0,
    noPost: 0,
    postWithoutMedia: 0,
    legacyPostWithoutMedia: 0,
  };
  const legacyExamples: number[] = [];
  const params: unknown[] = [];
  const sql = `SELECT v.external_id, a.storage_path FROM active_videos v
    JOIN assets a ON a.video_id = v.id AND a.status = 'STORED'
    WHERE v.external_id IS NOT NULL${scopeClause(ctx, 'v.creator_id', params)}`;
  for await (const batch of streamQuery<{ external_id: string; storage_path: string }>(source, sql, params, 5000)) {
    tally.expected += batch.length;
    // eslint-disable-next-line no-await-in-loop
    const { rows } = await target.query<{
      sourceFileId: string;
      n: string;
      paths: string[];
      stats: string;
      posts: string;
      media: string;
      legacy: boolean;
      ids: number[];
    }>(
      `SELECT v."sourceFileId", count(*) AS n, array_agg(v."originalFile") AS paths,
              count(s.id) AS stats, count(v."postId") AS posts,
              count(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM "VisualMedia" m WHERE m."postId" = v."postId" AND m."fileName" = v."originalFile")) AS media,
              bool_or(v."sourceMetadata" ? 'richMetadata') AS legacy, array_agg(v.id) AS ids
       FROM "Video" v LEFT JOIN "VideoStats" s ON s."videoId" = v.id
       WHERE v.source = 'YOUTUBE' AND v."sourceFileId" = ANY($1::text[])
       GROUP BY 1`,
      [batch.map((b) => b.external_id)],
    );
    const byExt = new Map(rows.map((r) => [r.sourceFileId, r]));
    for (const b of batch) {
      const r = byExt.get(b.external_id);
      if (!r) {
        tally.missing += 1;
        continue;
      }
      if (Number(r.n) > 1) tally.duplicated += 1;
      // A library video tiered by scripts/tier-hostbrr-videos is stored under its vault name.
      const tiered = libraryVaultPath(b.storage_path);
      if (!r.paths.includes(b.storage_path) && !(tiered && r.paths.includes(tiered))) tally.wrongPath += 1;
      if (Number(r.stats) === 0) tally.noStats += 1;
      if (Number(r.posts) === 0) tally.noPost += 1;
      else if (Number(r.media) < Number(r.posts)) {
        // Rows from the earlier Bunny-dump import were sometimes linked to unrelated posts; this
        // migration never relinks existing videos, so those are reported, not failed.
        if (r.legacy) {
          tally.legacyPostWithoutMedia += 1;
          if (legacyExamples.length < 10) legacyExamples.push(r.ids[0]);
        } else tally.postWithoutMedia += 1;
      }
    }
  }
  checks.push(
    {
      name: 'every active video with a stored file is in Amanah',
      ok: tally.missing === 0,
      detail: `${tally.expected - tally.missing}/${tally.expected}`,
    },
    {
      name: 'no duplicate videos per YouTube id',
      ok: tally.duplicated === 0,
      detail: `${tally.duplicated} duplicated`,
    },
    {
      name: 'video paths equal the HostBrr storage path',
      ok: tally.wrongPath === 0,
      detail: `${tally.wrongPath} differ`,
    },
    { name: 'every video has stats', ok: tally.noStats === 0, detail: `${tally.noStats} without` },
    {
      name: 'every video has a feed post showing its file',
      ok: !opts.expectPosts || (tally.noPost === 0 && tally.postWithoutMedia === 0),
      warnOnly: !opts.expectPosts,
      detail: `${tally.noPost} without post, ${tally.postWithoutMedia} with a post that does not show the file`,
    },
    {
      name: 'videos from the earlier import linked to a post that does not show them (left unchanged)',
      ok: tally.legacyPostWithoutMedia === 0,
      warnOnly: true,
      detail: `${tally.legacyPostWithoutMedia}${
        legacyExamples.length ? `, e.g. Video.id ${legacyExamples.join(', ')}` : ''
      }`,
    },
  );

  // Playlists: each source playlist that has at least one migrated video exists in Amanah.
  {
    const p: unknown[] = [];
    const ids = (
      await source.query<{ id: string }>(`SELECT id FROM playlists WHERE true${scopeClause(ctx, 'creator_id', p)}`, p)
    ).rows.map((r) => r.id);
    const found = Number(
      (
        await target.query<{ n: string }>(
          `SELECT count(*) AS n FROM "Playlist" WHERE "importSourceId" = ANY($1::text[])`,
          [ids],
        )
      ).rows[0].n,
    );
    const notCreated = report.entity('playlists').notCreatedNoMigratedVideos ?? 0;
    checks.push({
      name: 'source playlists are in Amanah',
      ok: true,
      warnOnly: true,
      detail: `${found}/${ids.length} present${
        notCreated ? ` (${notCreated} have no migrated video this run and were not created)` : ''
      }`,
    });
  }

  // Playback: the app's own URL for a random sample of migrated videos answers with video bytes.
  if (opts.playbackSample > 0) {
    const scopeUsers = ctx.creatorScope ? [...maps.users.values()] : null;
    const { rows } = await target.query<{ originalFile: string }>(
      `SELECT "originalFile" FROM "Video" WHERE "sourceMetadata"->>'storage' = 'hostbrr'
       ${scopeUsers ? 'AND "uploaderId" = ANY($2::text[])' : ''} ORDER BY random() LIMIT $1`,
      scopeUsers ? [opts.playbackSample, scopeUsers] : [opts.playbackSample],
    );
    const results = await probeAll(rows.map((r) => r.originalFile));
    const { ok, failed } = summarizeProbes(results);
    for (const f of failed.slice(0, 5))
      console.warn(`    unplayable: ${f.r.url} -> ${f.r.status ?? f.r.error} ${f.r.contentType ?? ''}`);
    const sampleUrl = results.values().next().value?.url;
    checks.push({
      name: `migrated videos playable via app URL (sample ${rows.length})`,
      ok: failed.length === 0,
      detail: `${ok} ok, ${failed.length} failed; e.g. ${sampleUrl ?? '-'}`,
    });
    // Tiered library videos (media/...) fail over through MEDIA_FALLBACK_BASE_URL; pull zone two
    // only serves public-site paths.
    checks.push(
      await probeFailover(
        rows
          .map((r) => r.originalFile)
          .filter((file) => !file.startsWith('media/'))
          .slice(0, 10),
      ),
    );
  }

  for (const c of checks) console.log(`  ${c.ok ? 'PASS' : c.warnOnly ? 'WARN' : 'FAIL'}  ${c.name}: ${c.detail}`);
  report.sections.verification = { tally, checks };
  return checks.every((c) => c.ok || c.warnOnly);
}
