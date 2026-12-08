import { City, Country, State } from 'country-state-city';

export type LocationSuggestion = {
  id: string;
  /** Canonical string stored on TargetingRule.locations */
  label: string;
  type: 'country' | 'state' | 'city';
  countryName: string;
  latitude: number | null;
  longitude: number | null;
};

const MAX_RESULTS = 30;

function normalize(value: string) {
  return value.trim().toLowerCase();
}

function parseCoord(value?: string | null): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function pushUnique(out: LocationSuggestion[], seen: Set<string>, item: LocationSuggestion) {
  if (out.length >= MAX_RESULTS) return false;
  if (seen.has(item.label.toLowerCase())) return false;
  seen.add(item.label.toLowerCase());
  out.push(item);
  return true;
}

function cityLabel(cityName: string, stateName: string | undefined, countryName: string) {
  return stateName ? `${cityName}, ${stateName}, ${countryName}` : `${cityName}, ${countryName}`;
}

function rankName(name: string, q: string) {
  const n = name.toLowerCase();
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  if (n.includes(` ${q}`)) return 2;
  if (n.includes(q)) return 3;
  return 9;
}

/**
 * Search countries → states/provinces → cities for ads targeting.
 * Multi-select stores human-readable labels (matched against user address).
 */
export function searchAdLocations(query: string): LocationSuggestion[] {
  const q = normalize(query);
  if (q.length < 1) return [];

  const out: LocationSuggestion[] = [];
  const seen = new Set<string>();
  const countries = Country.getAllCountries();

  const matchedCountries = countries
    .filter((c) => c.name.toLowerCase().includes(q))
    .sort((a, b) => {
      const ra = rankName(a.name, q);
      const rb = rankName(b.name, q);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

  for (const country of matchedCountries.slice(0, 6)) {
    pushUnique(out, seen, {
      id: `country:${country.isoCode}`,
      label: country.name,
      type: 'country',
      countryName: country.name,
      latitude: parseCoord(country.latitude),
      longitude: parseCoord(country.longitude),
    });
  }

  // Strong country hit → regions + cities under that country.
  for (const country of matchedCountries.slice(0, 2)) {
    const countryQ = country.name.toLowerCase();
    const strongHit = rankName(country.name, q) <= 2;
    if (!strongHit) continue;

    const states = [...(State.getStatesOfCountry(country.isoCode) ?? [])].sort((a, b) => {
      const ra = rankName(a.name, q);
      const rb = rankName(b.name, q);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });

    let stateCount = 0;
    for (const state of states) {
      if (stateCount >= 10 || out.length >= MAX_RESULTS) break;
      // When query is the country, list regions; otherwise only matching region names.
      if (!(countryQ.startsWith(q) || countryQ === q || state.name.toLowerCase().includes(q))) continue;
      if (pushUnique(out, seen, {
        id: `state:${country.isoCode}:${state.isoCode}`,
        label: `${state.name}, ${country.name}`,
        type: 'state',
        countryName: country.name,
        latitude: parseCoord(state.latitude),
        longitude: parseCoord(state.longitude),
      })) {
        stateCount += 1;
      }
    }

    const browsingCountry = countryQ === q || countryQ.startsWith(q);

    const cities = [...(City.getCitiesOfCountry(country.isoCode) ?? [])].sort((a, b) => {
      if (browsingCountry) return a.name.localeCompare(b.name);
      const ra = rankName(a.name, q);
      const rb = rankName(b.name, q);
      if (ra !== rb) return ra - rb;
      return a.name.length - b.name.length || a.name.localeCompare(b.name);
    });

    let cityCount = 0;
    for (const city of cities) {
      if (cityCount >= 15 || out.length >= MAX_RESULTS) break;
      const cityRank = rankName(city.name, q);
      // Country query → browse cities alphabetically; otherwise require name match.
      if (!browsingCountry && cityRank > 3) continue;
      const state = city.stateCode
        ? State.getStateByCodeAndCountry(city.stateCode, country.isoCode)
        : undefined;
      if (
        pushUnique(out, seen, {
          id: `city:${country.isoCode}:${city.stateCode ?? ''}:${city.name}`,
          label: cityLabel(city.name, state?.name, country.name),
          type: 'city',
          countryName: country.name,
          latitude: parseCoord(city.latitude),
          longitude: parseCoord(city.longitude),
        })
      ) {
        cityCount += 1;
      }
    }
  }

  // Free-text region / city search when query isn't a country.
  if (matchedCountries.length === 0) {
    const states = State.getAllStates()
      .filter((s) => s.name.toLowerCase().includes(q))
      .sort((a, b) => rankName(a.name, q) - rankName(b.name, q) || a.name.localeCompare(b.name));

    for (const state of states) {
      if (out.length >= MAX_RESULTS) break;
      const country = Country.getCountryByCode(state.countryCode);
      if (!country) continue;
      pushUnique(out, seen, {
        id: `state:${state.countryCode}:${state.isoCode}`,
        label: `${state.name}, ${country.name}`,
        type: 'state',
        countryName: country.name,
        latitude: parseCoord(state.latitude),
        longitude: parseCoord(state.longitude),
      });
    }

    if (q.length >= 2 && out.length < MAX_RESULTS) {
      const scored: Array<{ city: (ReturnType<typeof City.getAllCities>)[number]; rank: number }> = [];
      for (const city of City.getAllCities()) {
        const rank = rankName(city.name, q);
        // Prefer prefix matches for short queries to avoid noise ("teh" → Tehran, not Batehaven).
        if (q.length <= 3 && rank > 1) continue;
        if (rank > 3) continue;
        scored.push({ city, rank });
        if (scored.length > 200 && rank === 0) break;
      }
      scored.sort(
        (a, b) =>
          a.rank - b.rank ||
          a.city.name.length - b.city.name.length ||
          a.city.name.localeCompare(b.city.name),
      );

      for (const { city } of scored) {
        if (out.length >= MAX_RESULTS) break;
        const country = Country.getCountryByCode(city.countryCode);
        if (!country) continue;
        const state = city.stateCode
          ? State.getStateByCodeAndCountry(city.stateCode, city.countryCode)
          : undefined;
        pushUnique(out, seen, {
          id: `city:${city.countryCode}:${city.stateCode ?? ''}:${city.name}`,
          label: cityLabel(city.name, state?.name, country.name),
          type: 'city',
          countryName: country.name,
          latitude: parseCoord(city.latitude),
          longitude: parseCoord(city.longitude),
        });
      }
    }
  }

  return out;
}
