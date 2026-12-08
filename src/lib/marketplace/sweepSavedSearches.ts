/**
 * The saved-search alert sweep — "tell me when an iPhone under 200k gets listed".
 *
 * Runs per saved search rather than per new listing: replaying the stored query through
 * the very same parser and `WHERE` builder the live feed uses is what guarantees an
 * alert means exactly what browsing would have shown. Matching a listing against filters
 * by hand would be a second implementation to keep in step, and it would silently rot
 * every time a filter is added to browse.
 *
 * Idempotent via `lastCheckedAt`: only listings created after the watermark are
 * considered, and the watermark moves to the sweep's start time afterwards.
 */
import prisma from '@/lib/prisma/prisma';
import { buildPrismaWhere, parseBrowseQueryString } from '@/app/api/marketplace/browseQuery';
import { notifyMarketplace } from '@/lib/marketplaceActivity';

/**
 * Most alerts one search may raise in a single run. A seller bulk-listing 200 items
 * should not produce 200 notifications; the watermark still moves past the remainder, so
 * the excess is dropped rather than deferred — a stale backlog is worth less than an
 * inbox the user can actually read.
 */
const MAX_ALERTS_PER_SEARCH = 5;

export interface SavedSearchSweepResult {
  /** Saved searches examined. */
  searches: number;
  /** Notifications written. */
  notified: number;
}

export async function sweepSavedSearches(): Promise<SavedSearchSweepResult> {
  const startedAt = new Date();

  const searches = await prisma.marketplaceSavedSearch.findMany({
    where: { notify: true },
    select: { id: true, userId: true, queryString: true, lastCheckedAt: true },
    orderBy: { id: 'asc' },
  });

  // One listing can satisfy several of a user's searches. They only need telling once.
  const alertedByUser = new Map<string, Set<number>>();
  let notified = 0;

  for (const search of searches) {
    const params = parseBrowseQueryString(search.queryString);

    const matches = await prisma.marketplaceListing.findMany({
      // AND rather than a spread: `buildPrismaWhere` sets `createdAt` itself when the
      // search carries a `postedWithin`, and overwriting that key would quietly drop it.
      where: {
        AND: [
          buildPrismaWhere(params),
          { createdAt: { gt: search.lastCheckedAt } },
          // Your own listing matching your own search is not news.
          { sellerId: { not: search.userId } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_ALERTS_PER_SEARCH,
      select: { id: true, sellerId: true },
    });

    const alreadyAlerted = alertedByUser.get(search.userId) ?? new Set<number>();

    for (const listing of matches) {
      if (alreadyAlerted.has(listing.id)) continue;

      await notifyMarketplace({
        type: 'MARKETPLACE_SAVED_SEARCH_MATCH',
        listingId: listing.id,
        // Which search matched, so the notification can link back to it.
        relatedId: search.id,
        actorId: listing.sellerId,
        recipientId: search.userId,
      });

      alreadyAlerted.add(listing.id);
      notified += 1;
    }

    alertedByUser.set(search.userId, alreadyAlerted);

    await prisma.marketplaceSavedSearch.update({
      where: { id: search.id },
      data: { lastCheckedAt: startedAt },
    });
  }

  return { searches: searches.length, notified };
}
