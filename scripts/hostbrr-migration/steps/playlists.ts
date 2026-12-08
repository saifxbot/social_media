import type { Context, Mappings } from '../context';
import { scopeClause } from '../context';
import { applyBatch, insertRows } from '../db';

interface SourcePlaylist {
  id: string;
  creator_id: string;
  channel_id: string | null;
  title: string;
  description: string | null;
}

interface TargetPlaylist {
  id: number;
  importSourceId: string | null;
  userId: string | null;
  channelId: number | null;
  title: string;
  description: string | null;
}

interface Item {
  position: number;
  videoId: number;
}

interface Op {
  src: SourcePlaylist;
  kind: 'inserted' | 'updated' | 'linked';
  playlistId: number | null;
  insert?: { userId: string; channelId: number | null };
  fields: Record<string, unknown>;
  newItems: Item[];
  changedItems: Item[];
}

const PLAYLIST_BATCH = 200;

async function writeOp(ctx: Context, op: Op): Promise<void> {
  let { playlistId } = op;
  if (op.insert) {
    const { rows } = await insertRows(
      ctx.target,
      'Playlist',
      [
        { name: 'title' },
        { name: 'description' },
        { name: 'userId' },
        { name: 'channelId' },
        { name: 'importSourceId' },
      ],
      [[op.src.title, op.src.description, op.insert.userId, op.insert.channelId, op.src.id]],
      'RETURNING id',
    );
    playlistId = rows[0].id;
  } else if (Object.keys(op.fields).length) {
    const cols = Object.keys(op.fields);
    await ctx.target.query(
      `UPDATE "Playlist" SET ${cols.map((c, i) => `"${c}" = $${i + 2}`).join(', ')} WHERE id = $1`,
      [playlistId, ...cols.map((c) => op.fields[c])],
    );
  }

  if (op.newItems.length) {
    await ctx.target.query(
      `INSERT INTO "PlaylistItem" ("playlistId", "videoId", position)
       SELECT $1, d.vid, d.pos FROM unnest($2::int[], $3::int[]) AS d(vid, pos)
       ON CONFLICT ("playlistId", position) DO NOTHING`,
      [playlistId, op.newItems.map((it) => it.videoId), op.newItems.map((it) => it.position)],
    );
  }
  if (op.changedItems.length) {
    await ctx.target.query(
      `UPDATE "PlaylistItem" pi SET "videoId" = d.vid
       FROM unnest($2::int[], $3::int[]) AS d(vid, pos)
       WHERE pi."playlistId" = $1 AND pi.position = d.pos`,
      [playlistId, op.changedItems.map((it) => it.videoId), op.changedItems.map((it) => it.position)],
    );
  }
}

async function processBatch(
  ctx: Context,
  maps: Mappings,
  batch: SourcePlaylist[],
  lookup: {
    byImport: Map<string, TargetPlaylist>;
    unlinkedByKey: Map<string, TargetPlaylist[]>;
    duplicateKeys: Set<string>;
  },
): Promise<void> {
  const { report } = ctx;
  const sourceItems = (
    await ctx.source.query<{ playlist_id: string; position: number; external_id: string }>(
      `SELECT pv.playlist_id, pv.position, v.external_id
       FROM playlist_videos pv JOIN active_videos v ON v.id = pv.video_id
       WHERE pv.playlist_id = ANY($1::uuid[]) AND v.external_id IS NOT NULL
       ORDER BY pv.playlist_id, pv.position, pv.created_at`,
      [batch.map((p) => p.id)],
    )
  ).rows;

  const videoIds = new Map<string, number>();
  const externalIds = [...new Set(sourceItems.map((r) => r.external_id))];
  if (externalIds.length) {
    const { rows } = await ctx.target.query<{ sourceFileId: string; id: number }>(
      `SELECT DISTINCT ON ("sourceFileId") "sourceFileId", id FROM "Video"
       WHERE source = 'YOUTUBE' AND "sourceFileId" = ANY($1::text[]) ORDER BY "sourceFileId", id`,
      [externalIds],
    );
    for (const r of rows) videoIds.set(r.sourceFileId, r.id);
  }
  if (!ctx.apply)
    for (const ext of externalIds) if (!videoIds.has(ext) && maps.plannedVideoIds.has(ext)) videoIds.set(ext, -1);

  // One video per position (the source's first row wins), only videos that exist in Amanah.
  const itemsByPlaylist = new Map<string, Item[]>();
  const seenPositions = new Set<string>();
  for (const r of sourceItems) {
    const list = itemsByPlaylist.get(r.playlist_id) ?? [];
    itemsByPlaylist.set(r.playlist_id, list);
    const videoId = videoIds.get(r.external_id);
    const key = `${r.playlist_id}:${r.position}`;
    if (videoId == null || seenPositions.has(key)) continue;
    seenPositions.add(key);
    list.push({ position: r.position, videoId });
  }

  // Resolve each source playlist to an existing Amanah playlist (or none).
  const matched = new Map<string, { playlist: TargetPlaylist; linked: boolean }>();
  for (const src of batch) {
    const direct = lookup.byImport.get(src.id);
    if (direct) {
      matched.set(src.id, { playlist: direct, linked: false });
      continue;
    }
    const userId = maps.users.get(src.creator_id);
    const candidates = userId ? lookup.unlinkedByKey.get(`${userId}\u0000${src.title}`) ?? [] : [];
    if (candidates.length === 1 && !lookup.duplicateKeys.has(`${src.creator_id}\u0000${src.title}`)) {
      matched.set(src.id, { playlist: candidates[0], linked: true });
    }
  }
  const matchedIds = [...matched.values()].map((m) => m.playlist.id);
  const existingItems = new Map<number, Map<number, number>>();
  if (matchedIds.length) {
    const { rows } = await ctx.target.query<{ playlistId: number; position: number; videoId: number }>(
      `SELECT "playlistId", position, "videoId" FROM "PlaylistItem" WHERE "playlistId" = ANY($1::int[])`,
      [matchedIds],
    );
    for (const r of rows) {
      if (!existingItems.has(r.playlistId)) existingItems.set(r.playlistId, new Map());
      existingItems.get(r.playlistId)!.set(r.position, r.videoId);
    }
  }

  const ops: Op[] = [];
  for (const src of batch) {
    const userId = maps.users.get(src.creator_id);
    if (!userId) {
      report.fail(
        'playlists',
        { playlistId: src.id, creatorId: src.creator_id },
        new Error('creator has no Amanah user'),
      );
      continue;
    }
    const mappedChannel = src.channel_id ? maps.channels.get(src.channel_id) ?? null : null;
    const items = itemsByPlaylist.get(src.id) ?? [];
    const match = matched.get(src.id);

    if (!match) {
      if (!items.length) {
        report.bump('playlists', 'notCreatedNoMigratedVideos');
        continue;
      }
      ops.push({
        src,
        kind: 'inserted',
        playlistId: null,
        insert: { userId, channelId: mappedChannel },
        fields: {},
        newItems: items,
        changedItems: [],
      });
      continue;
    }

    const { playlist, linked } = match;
    const fields: Record<string, unknown> = {};
    if (linked) fields.importSourceId = src.id;
    if (src.title?.trim() && src.title !== playlist.title) fields.title = src.title;
    if (src.description && src.description !== playlist.description) fields.description = src.description;
    if (playlist.channelId == null && mappedChannel != null && mappedChannel > 0) fields.channelId = mappedChannel;
    const have = existingItems.get(playlist.id) ?? new Map<number, number>();
    const newItems = items.filter((it) => !have.has(it.position));
    const changedItems = items.filter(
      (it) => have.has(it.position) && have.get(it.position) !== it.videoId && it.videoId > 0,
    );

    if (!Object.keys(fields).length && !newItems.length && !changedItems.length) {
      report.bump('playlists', 'skipped');
      continue;
    }
    ops.push({ src, kind: linked ? 'linked' : 'updated', playlistId: playlist.id, fields, newItems, changedItems });
  }

  const failed = new Set<Op>();
  if (ctx.apply) {
    await applyBatch(
      ctx.target,
      ops,
      async (items) => {
        for (const op of items) {
          // eslint-disable-next-line no-await-in-loop
          await writeOp(ctx, op);
        }
      },
      (op, err) => {
        failed.add(op);
        report.fail('playlists', { playlistId: op.src.id, title: op.src.title }, err);
      },
    );
  }
  for (const op of ops) {
    if (failed.has(op)) continue;
    report.bump('playlists', op.kind);
    report.bump('playlistItems', 'inserted', op.newItems.length);
    report.bump('playlistItems', 'updated', op.changedItems.length);
  }
}

/**
 * Playlists and their items. A playlist is matched by Playlist.importSourceId = playlists.id, or,
 * for a playlist imported before the source ids were regenerated, by owner + title when that pair
 * is unique on both sides. Items reference videos through their YouTube id and only resolve to
 * videos that exist in Amanah (so never to skipped_videos). Items are added or repointed by
 * position, never removed; a new playlist none of whose videos are in Amanah is not created.
 */
export async function migratePlaylists(ctx: Context, maps: Mappings): Promise<void> {
  const { report } = ctx;
  const params: unknown[] = [];
  const { rows: playlists } = await ctx.source.query<SourcePlaylist>(
    `SELECT id, creator_id, channel_id, title, description FROM playlists
     WHERE true${scopeClause(ctx, 'creator_id', params)} ORDER BY id`,
    params,
  );
  const allSourceIds = new Set(
    (await ctx.source.query<{ id: string }>('SELECT id FROM playlists')).rows.map((r) => r.id),
  );
  const duplicateKeys = new Set(
    (
      await ctx.source.query<{ creator_id: string; title: string }>(
        'SELECT creator_id, title FROM playlists GROUP BY 1, 2 HAVING count(*) > 1',
      )
    ).rows.map((r) => `${r.creator_id}\u0000${r.title}`),
  );

  const userIds = [...new Set(maps.users.values())].filter((id) => !id.startsWith('planned:'));
  const existing = (
    await ctx.target.query<TargetPlaylist>(
      `SELECT id, "importSourceId", "userId", "channelId", title, description FROM "Playlist"
       WHERE "importSourceId" IS NOT NULL OR "userId" = ANY($1::text[])`,
      [userIds],
    )
  ).rows;
  const byImport = new Map<string, TargetPlaylist>();
  const unlinkedByKey = new Map<string, TargetPlaylist[]>();
  for (const p of existing) {
    if (p.importSourceId && allSourceIds.has(p.importSourceId)) {
      byImport.set(p.importSourceId, p);
    } else if (p.userId) {
      const key = `${p.userId}\u0000${p.title}`;
      unlinkedByKey.set(key, [...(unlinkedByKey.get(key) ?? []), p]);
    }
  }

  for (let i = 0; i < playlists.length; i += PLAYLIST_BATCH) {
    // eslint-disable-next-line no-await-in-loop
    await processBatch(ctx, maps, playlists.slice(i, i + PLAYLIST_BATCH), { byImport, unlinkedByKey, duplicateKeys });
  }
  report.printEntity('playlists');
  report.printEntity('playlistItems');
}
