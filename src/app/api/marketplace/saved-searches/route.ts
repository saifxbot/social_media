/**
 * GET  /api/marketplace/saved-searches — the viewer's saved searches, newest first.
 * POST /api/marketplace/saved-searches — store the filters currently applied.
 *
 * The criteria travel as the browse query string, normalised through
 * `src/features/marketplace/savedSearch.ts` on the way in. Storing the raw string the
 * feed already speaks means reopening a search is a redirect, and the alert sweep can
 * replay it through the live parser instead of reimplementing the filters.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { buildPrismaWhere, parseBrowseQueryString } from '@/app/api/marketplace/browseQuery';
import { marketplaceSavedSearchCreateSchema } from '@/lib/validations/marketplace';
import {
  SAVED_SEARCH_LIMIT,
  describeSavedSearch,
  isEmptySavedSearch,
  normalizeSavedSearchQuery,
} from '@/features/marketplace/savedSearch';
import { GetMarketplaceSavedSearch } from '@/types/definitions';

/**
 * How many new listings match each search since the user last opened it. One count per
 * search, which is bounded by SAVED_SEARCH_LIMIT and only paid on this rarely-hit route.
 */
async function countNewMatches(
  queryString: string,
  since: Date,
  userId: string,
): Promise<number> {
  return prisma.marketplaceListing.count({
    where: {
      AND: [
        buildPrismaWhere(parseBrowseQueryString(queryString)),
        { createdAt: { gt: since } },
        { sellerId: { not: userId } },
      ],
    },
  });
}

export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const searches = await prisma.marketplaceSavedSearch.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, queryString: true, notify: true, createdAt: true, lastOpenedAt: true },
  });

  const withCounts = await Promise.all(
    searches.map(async ({ lastOpenedAt, ...search }) => ({
      ...search,
      newMatchCount: await countNewMatches(search.queryString, lastOpenedAt, user.id),
    })),
  );

  return NextResponse.json<GetMarketplaceSavedSearch[]>(withCounts);
}

export async function POST(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  try {
    const body = marketplaceSavedSearchCreateSchema.parse(await request.json());
    const queryString = normalizeSavedSearchQuery(body.queryString);

    // "Save everything" is a subscription to the whole marketplace — almost certainly a
    // misclick, and as an alert it would notify on every listing posted.
    if (isEmptySavedSearch(queryString)) {
      return NextResponse.json({ error: 'Apply at least one filter before saving a search.' }, { status: 400 });
    }

    const existing = await prisma.marketplaceSavedSearch.findFirst({
      where: { userId: user.id, queryString },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json({ error: 'You have already saved this search.' }, { status: 409 });
    }

    const count = await prisma.marketplaceSavedSearch.count({ where: { userId: user.id } });
    if (count >= SAVED_SEARCH_LIMIT) {
      return NextResponse.json(
        { error: `You can keep up to ${SAVED_SEARCH_LIMIT} saved searches. Delete one to add another.` },
        { status: 409 },
      );
    }

    const created = await prisma.marketplaceSavedSearch.create({
      data: {
        userId: user.id,
        name: body.name || describeSavedSearch(queryString),
        queryString,
        notify: body.notify ?? true,
      },
      select: { id: true, name: true, queryString: true, notify: true, createdAt: true },
    });

    // Nothing can have matched in the instant since it was saved.
    return NextResponse.json<GetMarketplaceSavedSearch>({ ...created, newMatchCount: 0 }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid search.' }, { status: 422 });
    }
    console.error('[POST /api/marketplace/saved-searches]', error);
    return NextResponse.json({ error: 'Failed to save this search.' }, { status: 500 });
  }
}
