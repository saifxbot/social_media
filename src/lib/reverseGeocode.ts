export type GeocodedAddress = {
  neighbourhood?: string;
  suburb?: string;
  hamlet?: string;
  village?: string;
  town?: string;
  city?: string;
  city_district?: string;
  county?: string;
  state?: string;
  country?: string;
};

export type GeocodedNameDetails = Record<string, string | undefined>;

const MAX_LOCATION_LENGTH = 120;

/** OSM often stores local-script names; listing copy should stay in English. */
function isEnglishLabel(value: string) {
  return !/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\u1100-\u11FF\u3040-\u30FF\u3400-\u9FFF]/.test(value);
}

function englishName(namedetails?: GeocodedNameDetails | null): string | null {
  const name = namedetails?.['name:en']?.trim() || namedetails?.name?.trim();
  return name && isEnglishLabel(name) ? name : null;
}

function pickEnglish(...values: Array<string | undefined | null>): string | undefined {
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed && isEnglishLabel(trimmed)) return trimmed;
  }
  return undefined;
}

/** Turn a reverse-geocode payload into the short "City, area" string the listing form uses. */
export function formatGeocodedLocation(
  address?: GeocodedAddress | null,
  displayName?: string | null,
  namedetails?: GeocodedNameDetails | null,
): string {
  if (address) {
    const locality = pickEnglish(
      address.neighbourhood,
      address.suburb,
      address.city_district,
      address.hamlet,
      address.village,
    );
    const city = pickEnglish(address.city, address.town, address.village, address.county);
    const parts: string[] = [];
    if (locality && locality !== city) parts.push(locality);
    if (city) parts.push(city);
    const state = pickEnglish(address.state);
    if (state && state !== city && parts.length < 2) parts.push(state);
    const country = pickEnglish(address.country);
    if (country && parts.length < 2) parts.push(country);
    const formatted = parts.join(', ').trim();
    if (formatted) return formatted.slice(0, MAX_LOCATION_LENGTH);
  }

  const fromNames = englishName(namedetails);
  if (fromNames) return fromNames.slice(0, MAX_LOCATION_LENGTH);

  if (displayName) {
    const short = displayName
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part && isEnglishLabel(part))
      .slice(0, 2)
      .join(', ');
    if (short) return short.slice(0, MAX_LOCATION_LENGTH);
  }

  return 'Current location';
}

/** Resolve coordinates to a listing location label. Falls back so the field still updates. */
export async function reverseGeocodeLocation(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(`/api/geocode/reverse?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`);
    if (!res.ok) return 'Current location';
    const data = (await res.json()) as { location?: string };
    const location = data.location?.trim();
    return location ? location.slice(0, MAX_LOCATION_LENGTH) : 'Current location';
  } catch {
    return 'Current location';
  }
}
