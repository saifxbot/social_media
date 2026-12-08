/**
 * True when Bunny CDN env vars look like real credentials (not .env.example placeholders).
 * Safe for workers and API routes — no `server-only` import.
 */

const PLACEHOLDER_MARKERS = ['your_storage_zone_name', 'your_bunny_api_key', 'your-zone-name', 'your_'];

function looksLikePlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const lower = value.toLowerCase();
  return PLACEHOLDER_MARKERS.some((marker) => lower.includes(marker));
}

export function isBunnyConfigured(): boolean {
  return (
    !looksLikePlaceholder(process.env.BUNNY_STORAGE_ZONE) &&
    !looksLikePlaceholder(process.env.BUNNY_API_KEY) &&
    !looksLikePlaceholder(process.env.BUNNY_CDN_BASE)
  );
}
