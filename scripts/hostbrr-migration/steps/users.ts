import { createId } from '@paralleldrive/cuid2';
import type { Context, Mappings } from '../context';
import { scopeClause } from '../context';
import { applyBatch, insertRows } from '../db';
import { claimUnique, IMPORTED_BIO, placeholderEmail, slugify } from '../mapping';

interface Creator {
  id: string;
  external_id: string | null;
  name: string;
  email: string | null;
}

interface ExistingUser {
  id: string;
  importSourceId: string | null;
  email: string | null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * One Amanah user per source creator. Existing users are found by importSourceId (= creators.id),
 * or by the synthetic email of the very first imports, and are never modified, except that a
 * legacy match gets its importSourceId filled in. Only missing creators are inserted.
 */
export async function migrateUsers(ctx: Context, maps: Mappings): Promise<void> {
  const { report } = ctx;
  const params: unknown[] = [];
  const creators = (
    await ctx.source.query<Creator>(
      `SELECT id, external_id, name, email FROM creators WHERE true${scopeClause(ctx, 'id', params)} ORDER BY id`,
      params,
    )
  ).rows;

  const byImport = new Map<string, ExistingUser>();
  const byEmail = new Map<string, ExistingUser>();
  const usedUsernames = new Set<string>();
  const usedEmails = new Set<string>();
  const all = await ctx.target.query<ExistingUser & { username: string | null }>(
    `SELECT id, "importSourceId", email, username FROM "User"`,
  );
  for (const u of all.rows) {
    if (u.importSourceId) byImport.set(u.importSourceId, u);
    if (u.email) {
      byEmail.set(u.email.toLowerCase(), u);
      usedEmails.add(u.email.toLowerCase());
    }
    if (u.username) usedUsernames.add(u.username.toLowerCase());
  }
  const sourceCreatorIds = new Set(
    (await ctx.source.query<{ id: string }>('SELECT id FROM creators')).rows.map((r) => r.id),
  );

  const inserts: { creator: Creator; row: unknown[] }[] = [];
  const links: { creator: Creator; userId: string }[] = [];

  for (const creator of creators) {
    const existing = byImport.get(creator.id);
    if (existing) {
      maps.users.set(creator.id, existing.id);
      report.bump('users', 'skipped');
      continue;
    }

    const legacy = creator.external_id
      ? byEmail.get(`yt_${creator.external_id.toLowerCase()}@imported.amanah.local`)
      : undefined;
    if (legacy) {
      if (legacy.importSourceId && sourceCreatorIds.has(legacy.importSourceId)) {
        report.fail(
          'users',
          { creatorId: creator.id, userId: legacy.id },
          new Error('legacy user already belongs to another creator'),
        );
        continue;
      }
      maps.users.set(creator.id, legacy.id);
      links.push({ creator, userId: legacy.id });
      continue;
    }

    const username = claimUnique(slugify(creator.name), usedUsernames);
    // The creator's own address once the scraper records one, else a placeholder.
    const ownEmail = creator.email?.trim().toLowerCase();
    let email: string;
    if (ownEmail && EMAIL_RE.test(ownEmail) && !usedEmails.has(ownEmail)) {
      email = ownEmail;
      usedEmails.add(email);
    } else {
      email = placeholderEmail(creator.name, usedEmails);
    }

    const id = ctx.apply ? createId() : `planned:${creator.id}`;
    maps.users.set(creator.id, id);
    inserts.push({ creator, row: [id, creator.name, email, username, creator.id, IMPORTED_BIO] });
  }

  if (ctx.apply) {
    for (let i = 0; i < inserts.length; i += ctx.batchSize) {
      const batch = inserts.slice(i, i + ctx.batchSize);
      // eslint-disable-next-line no-await-in-loop
      await applyBatch(
        ctx.target,
        batch,
        async (items) => {
          await insertRows(
            ctx.target,
            'User',
            [
              { name: 'id' },
              { name: 'name' },
              { name: 'email' },
              { name: 'username' },
              { name: 'importSourceId' },
              { name: 'bio' },
            ],
            items.map((it) => it.row),
          );
        },
        (item, err) => {
          maps.users.delete(item.creator.id);
          report.fail('users', { creatorId: item.creator.id, name: item.creator.name }, err);
        },
      );
    }
    await applyBatch(
      ctx.target,
      links,
      async (items) => {
        for (const it of items) {
          // eslint-disable-next-line no-await-in-loop
          await ctx.target.query('UPDATE "User" SET "importSourceId" = $1 WHERE id = $2', [it.creator.id, it.userId]);
        }
      },
      (item, err) => {
        maps.users.delete(item.creator.id);
        report.fail('users', { creatorId: item.creator.id, userId: item.userId }, err);
      },
    );
  }

  // Failed rows were removed from the mapping above.
  report.bump('users', 'inserted', inserts.filter((it) => maps.users.has(it.creator.id)).length);
  report.bump('users', 'linked', links.filter((it) => maps.users.has(it.creator.id)).length);
  report.sections.usersSource = { creators: creators.length };
  report.printEntity('users');
}
