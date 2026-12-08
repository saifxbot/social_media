/**
 * GET /api/marketplace
 * - Returns ACTIVE marketplace listings (limit/offset paginated), used by the Marketplace browse page.
 * - Filters: category, search (title/description), minPrice, maxPrice, condition, postedWithin,
 *   location, and lat/lng + radiusKm for "within X km".
 * - Sorts: newest (default), price_asc, price_desc, distance.
 * See ./browseQuery.ts for how the params are parsed and executed.
 */

import { getServerUser } from '@/lib/getServerUser';
import { NextResponse } from 'next/server';
import { GetMarketplaceListing } from '@/types/definitions';
import { findBrowseListings, parseBrowseParams } from './browseQuery';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const params = parseBrowseParams(request.url);
  const listings = await findBrowseListings(params, user.id);

  return NextResponse.json<GetMarketplaceListing[]>(listings);
}
