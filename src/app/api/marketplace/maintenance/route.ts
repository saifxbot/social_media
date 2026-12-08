/**
 * POST /api/marketplace/maintenance
 * - Runs the listing-expiry and saved-search alert sweeps. Meant to be hit by a
 *   scheduler (cron / pm2), not by the app itself.
 *
 * Guarded by the `MARKETPLACE_MAINTENANCE_SECRET` env var, sent as
 * `Authorization: Bearer <secret>`. With no secret configured the route refuses to run
 * rather than defaulting open.
 */
import { NextResponse } from 'next/server';
import { sweepExpiredListings, expireOffersOnDeadListings } from '@/lib/marketplace/sweepExpiredListings';
import { sweepSavedSearches } from '@/lib/marketplace/sweepSavedSearches';

export async function POST(request: Request) {
  const secret = process.env.MARKETPLACE_MAINTENANCE_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Maintenance endpoint is not configured.' }, { status: 503 });
  }

  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sweep = await sweepExpiredListings();
  const offersExpired = await expireOffersOnDeadListings();
  // Runs after the expiry sweep so a listing that just went EXPIRED cannot be alerted on.
  const savedSearches = await sweepSavedSearches();

  return NextResponse.json({ ...sweep, offersExpired, savedSearches });
}
