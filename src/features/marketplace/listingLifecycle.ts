/**
 * Listing expiry rules, shared by the write path, the renew endpoint and the sweeper.
 *
 * Listings go stale quickly, so an unrenewed one drops out of browse after a fixed
 * window instead of sitting there forever with a price nobody honours.
 */

/** How long a freshly published or renewed listing stays ACTIVE. */
export const LISTING_LIFETIME_DAYS = 30;

/** Inside this window the seller is nudged to renew before the listing expires. */
export const LISTING_EXPIRY_WARNING_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

export function listingExpiryFrom(start: Date = new Date()): Date {
  return new Date(start.getTime() + LISTING_LIFETIME_DAYS * DAY_MS);
}

/** True once the listing is close enough to expiry that the seller should be warned. */
export function isExpiringSoon(expiresAt: Date | null): boolean {
  if (!expiresAt) return false;
  const msLeft = new Date(expiresAt).getTime() - Date.now();
  return msLeft > 0 && msLeft <= LISTING_EXPIRY_WARNING_DAYS * DAY_MS;
}

export function daysUntilExpiry(expiresAt: Date | null): number | null {
  if (!expiresAt) return null;
  return Math.ceil((new Date(expiresAt).getTime() - Date.now()) / DAY_MS);
}
