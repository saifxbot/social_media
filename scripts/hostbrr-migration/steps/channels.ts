import type { Context, Mappings } from '../context';
import { scopeClause } from '../context';
import { applyBatch, insertRows } from '../db';
import { claimUnique, handleBase } from '../mapping';

interface SourceChannel {
  id: string;
  creator_id: string;
  external_id: string | null;
  name: string;
  source_url: string | null;
}

interface TargetChannel {
  id: number;
  ownerId: string;
  name: string;
  about: string | null;
  importSourceId: string | null;
}

interface Update {
  src: SourceChannel;
  channel: TargetChannel;
  data: Record<string, unknown>;
  kind: 'linked' | 'updated';
}

/**
 * One Amanah channel per source channel, owned by the creator's user.
 *
 * Match order: Channel.importSourceId = channels.id, else the creator user's own channel. The
 * storage-recovery rebuild of the source regenerated channel ids, so channels imported earlier
 * carry ids that no longer exist in the source; those are relinked to the current id (only when
 * the old id is gone from the source and the owner has exactly one such channel, or one with the
 * same name). Name and the YouTube link in `about` follow the source; nothing else is touched.
 */
export async function migrateChannels(ctx: Context, maps: Mappings): Promise<void> {
  const { report } = ctx;
  const params: unknown[] = [];
  const sourceChannels = (
    await ctx.source.query<SourceChannel>(
      `SELECT id, creator_id, external_id, name, source_url FROM channels WHERE true${scopeClause(
        ctx,
        'creator_id',
        params,
      )} ORDER BY id`,
      params,
    )
  ).rows;
  const allSourceIds = new Set(
    (await ctx.source.query<{ id: string }>('SELECT id FROM channels')).rows.map((r) => r.id),
  );

  const targetChannels = (
    await ctx.target.query<TargetChannel & { handle: string }>(
      `SELECT id, "ownerId", name, about, "importSourceId", handle FROM "Channel"`,
    )
  ).rows;
  const byImport = new Map<string, TargetChannel>();
  const byOwner = new Map<string, TargetChannel[]>();
  const usedHandles = new Set<string>();
  for (const c of targetChannels) {
    if (c.importSourceId) byImport.set(c.importSourceId, c);
    if (!byOwner.has(c.ownerId)) byOwner.set(c.ownerId, []);
    byOwner.get(c.ownerId)!.push(c);
    usedHandles.add(c.handle.toLowerCase());
  }

  const inserts: { src: SourceChannel; row: unknown[] }[] = [];
  const updates: Update[] = [];
  let placeholder = 0;

  for (const src of sourceChannels) {
    const userId = maps.users.get(src.creator_id);
    if (!userId) {
      report.fail(
        'channels',
        { channelId: src.id, creatorId: src.creator_id },
        new Error('creator has no Amanah user'),
      );
      continue;
    }

    let channel = byImport.get(src.id);
    let relinked = false;
    if (!channel) {
      const candidates = (byOwner.get(userId) ?? []).filter(
        (c) => !c.importSourceId || !allSourceIds.has(c.importSourceId),
      );
      const pick = candidates.length === 1 ? candidates[0] : candidates.find((c) => c.name === src.name);
      if (!pick && candidates.length > 1) {
        report.fail(
          'channels',
          { channelId: src.id, userId },
          new Error(`owner has ${candidates.length} unlinked channels, none named "${src.name}"`),
        );
        continue;
      }
      if (pick) {
        channel = pick;
        relinked = true;
      }
    }

    if (channel) {
      maps.channels.set(src.id, channel.id);
      const data: Record<string, unknown> = {};
      if (relinked) data.importSourceId = src.id;
      if (src.name?.trim() && src.name !== channel.name) data.name = src.name;
      // `about` holds the YouTube link the importer wrote; text written in Amanah is kept.
      if (
        src.source_url &&
        src.source_url !== channel.about &&
        (!channel.about || /youtube\.com\//i.test(channel.about))
      ) {
        data.about = src.source_url;
      }
      if (Object.keys(data).length) updates.push({ src, channel, data, kind: relinked ? 'linked' : 'updated' });
      else report.bump('channels', 'skipped');
      continue;
    }

    const handle = claimUnique(handleBase(src.source_url, src.name), usedHandles, '', 30);
    if (!ctx.apply) {
      placeholder -= 1;
      maps.channels.set(src.id, placeholder);
    }
    inserts.push({ src, row: [userId, src.name, handle, src.id, src.source_url] });
  }

  const failedUpdates = new Set<Update>();
  if (ctx.apply) {
    for (let i = 0; i < inserts.length; i += ctx.batchSize) {
      // eslint-disable-next-line no-await-in-loop
      await applyBatch(
        ctx.target,
        inserts.slice(i, i + ctx.batchSize),
        async (items) => {
          const { rows } = await insertRows(
            ctx.target,
            'Channel',
            [{ name: 'ownerId' }, { name: 'name' }, { name: 'handle' }, { name: 'importSourceId' }, { name: 'about' }],
            items.map((it) => it.row),
            'RETURNING id, "importSourceId"',
          );
          for (const r of rows) maps.channels.set(r.importSourceId, r.id);
        },
        (item, err) => report.fail('channels', { channelId: item.src.id, name: item.src.name }, err),
      );
    }
    await applyBatch(
      ctx.target,
      updates,
      async (items) => {
        for (const u of items) {
          const cols = Object.keys(u.data);
          // eslint-disable-next-line no-await-in-loop
          await ctx.target.query(
            `UPDATE "Channel" SET ${cols.map((c, i) => `"${c}" = $${i + 2}`).join(', ')} WHERE id = $1`,
            [u.channel.id, ...cols.map((c) => u.data[c])],
          );
        }
      },
      (item, err) => {
        failedUpdates.add(item);
        report.fail('channels', { channelId: item.src.id, amanahChannelId: item.channel.id }, err);
      },
    );
  }

  report.bump('channels', 'inserted', inserts.filter((it) => maps.channels.has(it.src.id)).length);
  for (const u of updates) if (!failedUpdates.has(u)) report.bump('channels', u.kind);
  report.printEntity('channels');
}
