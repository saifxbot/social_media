import type { Context, Mappings } from '../context';
import { applyBatch, reserveIds } from '../db';
import { postTypeFor } from '../mapping';

interface Pending {
  id: number;
  uploaderId: string;
  originalFile: string;
  videoType: string | null;
}

/**
 * Feed, and a channel owner's own Videos tab, read Post + VisualMedia only, never the Video table,
 * so every imported video needs a post (as all earlier imported videos have). For imported
 * YouTube videos without one (Video.postId null): link the post that already shows the same file
 * for the same user, else create a Post + VisualMedia and link it. Post rows are built from the
 * Video row in SQL, so title, visibility, moderation state and publish date match it exactly.
 */
export async function migratePosts(ctx: Context, maps: Mappings): Promise<void> {
  const { report } = ctx;
  const scopedUsers = ctx.creatorScope ? [...maps.users.values()].filter((id) => !id.startsWith('planned:')) : null;

  /** Imported YouTube videos without a post; `userParam` is the placeholder number of the scope. */
  const where = (userParam: number) =>
    `v.source = 'YOUTUBE' AND v."postId" IS NULL AND v."sourceMetadata" ? 'ytIngestionVideoId'${
      scopedUsers ? ` AND v."uploaderId" = ANY($${userParam}::text[])` : ''
    }`;

  if (!ctx.apply) {
    const { rows } = await ctx.target.query<{ n: string }>(
      `SELECT count(*) AS n FROM "Video" v WHERE ${where(1)}`,
      scopedUsers ? [scopedUsers] : [],
    );
    report.bump('posts', 'inserted', Number(rows[0].n) + maps.plannedVideoIds.size);
    report.sections.postsDryRunNote =
      'Dry-run post count = existing imported videos without a post + videos the run would insert; linking to existing posts is only detected on --apply.';
    report.printEntity('posts');
    return;
  }

  let lastId = 0;
  for (;;) {
    // eslint-disable-next-line no-await-in-loop
    const { rows } = await ctx.target.query<Pending>(
      `SELECT v.id, v."uploaderId", v."originalFile", v."sourceMetadata"->>'videoType' AS "videoType"
       FROM "Video" v WHERE v.id > $1 AND ${where(2)} ORDER BY v.id LIMIT ${ctx.batchSize}`,
      scopedUsers ? [lastId, scopedUsers] : [lastId],
    );
    if (!rows.length) break;
    lastId = rows[rows.length - 1].id;

    // eslint-disable-next-line no-await-in-loop
    const media = await ctx.target.query<{ fileName: string; userId: string; postId: number }>(
      `SELECT DISTINCT ON ("fileName", "userId") "fileName", "userId", "postId"
       FROM "VisualMedia" WHERE type = 'VIDEO' AND "fileName" = ANY($1::text[])
       ORDER BY "fileName", "userId", "postId"`,
      [rows.map((r) => r.originalFile)],
    );
    const existingPost = new Map(media.rows.map((m) => [`${m.fileName}\u0000${m.userId}`, m.postId]));
    const links = rows
      .map((r) => ({ video: r, postId: existingPost.get(`${r.originalFile}\u0000${r.uploaderId}`) }))
      .filter((l): l is { video: Pending; postId: number } => l.postId != null);
    const linked = new Set(links.map((l) => l.video.id));
    const creates = rows.filter((r) => !linked.has(r.id));

    let failedLinks = 0;
    // eslint-disable-next-line no-await-in-loop
    await applyBatch(
      ctx.target,
      links,
      async (items) => {
        await ctx.target.query(
          `UPDATE "Video" v SET "postId" = d.pid
           FROM unnest($1::int[], $2::int[]) AS d(vid, pid)
           WHERE v.id = d.vid AND v."postId" IS NULL`,
          [items.map((l) => l.video.id), items.map((l) => l.postId)],
        );
      },
      (item, err) => {
        failedLinks += 1;
        report.fail('posts', { videoId: item.video.id }, err);
      },
    );
    report.bump('posts', 'linked', links.length - failedLinks);

    let failedCreates = 0;
    // eslint-disable-next-line no-await-in-loop
    await applyBatch(
      ctx.target,
      creates,
      async (items) => {
        const postIds = await reserveIds(ctx.target, 'Post', items.length);
        const vids = items.map((r) => r.id);
        await ctx.target.query(
          `INSERT INTO "Post" (id, "userId", content, description, visibility, "moderationStatus", "postType", "createdAt")
           SELECT d.pid, v."uploaderId", v.title, v.description, v.visibility::text::"PostVisibility",
                  v."moderationStatus", d.ptype::"PostType", v."createdAt"
           FROM unnest($1::int[], $2::int[], $3::text[]) AS d(vid, pid, ptype)
           JOIN "Video" v ON v.id = d.vid`,
          [vids, postIds, items.map((r) => postTypeFor(r.videoType))],
        );
        await ctx.target.query(
          `INSERT INTO "VisualMedia" (type, "fileName", "userId", "postId")
           SELECT 'VIDEO', v."originalFile", v."uploaderId", d.pid
           FROM unnest($1::int[], $2::int[]) AS d(vid, pid)
           JOIN "Video" v ON v.id = d.vid`,
          [vids, postIds],
        );
        await ctx.target.query(
          `UPDATE "Video" v SET "postId" = d.pid
           FROM unnest($1::int[], $2::int[]) AS d(vid, pid)
           WHERE v.id = d.vid`,
          [vids, postIds],
        );
      },
      (item, err) => {
        failedCreates += 1;
        report.fail('posts', { videoId: item.id }, err);
      },
    );
    report.bump('posts', 'inserted', creates.length - failedCreates);
  }
  report.printEntity('posts');
}
