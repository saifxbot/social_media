/**
 * Parsing + execution of the Marketplace browse query (`GET /api/marketplace`).
 *
 * Two execution paths:
 *  - Plain: everything expressible in Prisma, paginated with limit/offset.
 *  - Geo:   when the viewer supplied coordinates and asked for a radius and/or
 *           distance sort, a raw Haversine query resolves the ordered page of ids
 *           first and Prisma then hydrates them. The `WHERE` clauses of both paths
 *           mirror each other — change them together.
 */
import { MarketplaceCategory, MarketplaceListingCondition, Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { selectMarketplaceListing } from '@/lib/prisma/selectMarketplaceListing';
import { toGetMarketplaceListing } from '@/lib/prisma/toGetMarketplaceListing';
import { GetMarketplaceListing } from '@/types/definitions';

export const MARKETPLACE_SORTS = ['newest', 'price_asc', 'price_desc', 'distance'] as const;
export type MarketplaceSort = (typeof MARKETPLACE_SORTS)[number];

export const MARKETPLACE_POSTED_WITHIN = ['24h', '7d', '30d'] as const;
export type MarketplacePostedWithin = (typeof MARKETPLACE_POSTED_WITHIN)[number];

const POSTED_WITHIN_MS: Record<MarketplacePostedWithin, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'] as const;
// Defensive: avoid crashing route module evaluation if the Prisma enum fails to resolve at build time.
const CATEGORIES = (() => {
  try {
    return MarketplaceCategory ? (Object.values(MarketplaceCategory) as string[]) : [];
  } catch {
    return [];
  }
})();

const MAX_LIMIT = 48;
const EARTH_RADIUS_KM = 6371;
/** Degrees of latitude per kilometre — good enough to size a prefilter bounding box. */
const KM_PER_LAT_DEGREE = 111.045;

export interface BrowseParams {
  limit: number;
  offset: number;
  category?: MarketplaceCategory;
  subcategory?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  conditions: MarketplaceListingCondition[];
  postedWithin?: MarketplacePostedWithin;
  location?: string;
  /** Only listings whose seller is open to offers. */
  negotiableOnly?: boolean;
  /**
   * Category-specific field filters, e.g. `{ make: 'Toyota', transmission: 'Automatic' }`.
   * Arrives on the query string as `attr_make=Toyota`.
   */
  attributes: Record<string, string>;
  lat?: number;
  lng?: number;
  radiusKm?: number;
  sort: MarketplaceSort;
}

const ATTRIBUTE_PREFIX = 'attr_';
/** Cap so a crafted URL cannot turn one browse request into dozens of joins. */
const MAX_ATTRIBUTE_FILTERS = 8;

function parseNumber(value: string | null): number | undefined {
  if (value === null || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function parseBrowseParams(url: string): BrowseParams {
  const { searchParams } = new URL(url);

  const rawLimit = parseNumber(searchParams.get('limit')) ?? 12;
  const rawOffset = parseNumber(searchParams.get('offset')) ?? 0;

  const rawCategory = searchParams.get('category');
  const category =
    rawCategory && rawCategory !== 'ALL' && CATEGORIES.includes(rawCategory)
      ? (rawCategory as MarketplaceCategory)
      : undefined;

  const conditions = (searchParams.get('condition') ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter((c): c is MarketplaceListingCondition => (CONDITIONS as readonly string[]).includes(c));

  const rawPostedWithin = searchParams.get('postedWithin');
  const postedWithin = MARKETPLACE_POSTED_WITHIN.includes(rawPostedWithin as MarketplacePostedWithin)
    ? (rawPostedWithin as MarketplacePostedWithin)
    : undefined;

  const rawSort = searchParams.get('sort');
  const sort = MARKETPLACE_SORTS.includes(rawSort as MarketplaceSort) ? (rawSort as MarketplaceSort) : 'newest';

  const lat = parseNumber(searchParams.get('lat'));
  const lng = parseNumber(searchParams.get('lng'));
  const hasCoords = lat !== undefined && lng !== undefined && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

  const attributes: Record<string, string> = {};
  for (const [key, value] of searchParams.entries()) {
    if (!key.startsWith(ATTRIBUTE_PREFIX)) continue;
    if (Object.keys(attributes).length >= MAX_ATTRIBUTE_FILTERS) break;

    const attributeKey = key.slice(ATTRIBUTE_PREFIX.length);
    const trimmed = value.trim();
    if (attributeKey && trimmed) attributes[attributeKey] = trimmed;
  }

  return {
    limit: Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT),
    offset: Math.max(Math.trunc(rawOffset), 0),
    category,
    // A subcategory only means anything under its parent category.
    subcategory: category ? searchParams.get('subcategory')?.trim() || undefined : undefined,
    negotiableOnly: searchParams.get('negotiable') === 'true' || undefined,
    attributes,
    search: searchParams.get('search')?.trim() || undefined,
    minPrice: parseNumber(searchParams.get('minPrice')),
    maxPrice: parseNumber(searchParams.get('maxPrice')),
    conditions,
    postedWithin,
    location: searchParams.get('location')?.trim() || undefined,
    lat: hasCoords ? lat : undefined,
    lng: hasCoords ? lng : undefined,
    radiusKm: hasCoords ? parseNumber(searchParams.get('radiusKm')) : undefined,
    sort: sort === 'distance' && !hasCoords ? 'newest' : sort,
  };
}

/**
 * The same parser for criteria stored without an origin — a saved search keeps only the
 * query string, so it needs a base to parse against.
 */
export function parseBrowseQueryString(queryString: string): BrowseParams {
  return parseBrowseParams(`https://marketplace.local/?${queryString}`);
}

/** A geo query only makes sense once we know where the viewer is AND they asked to use it. */
function usesGeo(params: BrowseParams): params is BrowseParams & { lat: number; lng: number } {
  return (
    params.lat !== undefined &&
    params.lng !== undefined &&
    (params.radiusKm !== undefined || params.sort === 'distance')
  );
}

/**
 * Exported so the saved-search sweep matches on exactly the filters browse does. The geo
 * clauses are deliberately not part of this — see `sweepSavedSearches` for why a saved
 * search cannot use them.
 */
export function buildPrismaWhere(params: BrowseParams): Prisma.MarketplaceListingWhereInput {
  const { category, subcategory, search, minPrice, maxPrice, conditions, postedWithin, location } = params;
  const { negotiableOnly, attributes } = params;

  return {
    status: 'ACTIVE',
    ...(category && { category }),
    ...(subcategory && { subcategory }),
    ...(negotiableOnly && { isNegotiable: true }),
    // Each attribute filter is its own `some`, so the conditions AND together rather
    // than matching a single row that happens to satisfy one of them.
    ...(Object.keys(attributes).length > 0 && {
      AND: Object.entries(attributes).map(([key, value]) => ({
        attributes: { some: { key, value: { equals: value, mode: 'insensitive' as const } } },
      })),
    }),
    ...(search && {
      OR: [
        { title: { contains: search, mode: 'insensitive' as const } },
        { description: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
    ...((minPrice !== undefined || maxPrice !== undefined) && {
      price: {
        ...(minPrice !== undefined && { gte: minPrice }),
        ...(maxPrice !== undefined && { lte: maxPrice }),
      },
    }),
    ...(conditions.length > 0 && { condition: { in: conditions } }),
    ...(postedWithin && { createdAt: { gte: new Date(Date.now() - POSTED_WITHIN_MS[postedWithin]) } }),
    ...(location && { location: { contains: location, mode: 'insensitive' as const } }),
  };
}

function buildPrismaOrderBy(sort: MarketplaceSort): Prisma.MarketplaceListingOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ price: 'asc' }, { id: 'desc' }];
    case 'price_desc':
      return [{ price: 'desc' }, { id: 'desc' }];
    // 'distance' never reaches here — parseBrowseParams downgrades it without coordinates.
    default:
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}

/** Same filters as `buildPrismaWhere`, expressed as SQL for the Haversine path. */
function buildSqlConditions(params: BrowseParams & { lat: number; lng: number }): Prisma.Sql[] {
  const { category, subcategory, search, minPrice, maxPrice, conditions, postedWithin, location } = params;
  const { negotiableOnly, attributes, lat, lng, radiusKm } = params;

  const sql: Prisma.Sql[] = [Prisma.sql`l."status" = 'ACTIVE'`];

  // Radius needs coordinates. Distance-only sort keeps unlocated listings (NULLS LAST).
  if (radiusKm !== undefined) {
    sql.push(Prisma.sql`l."latitude" IS NOT NULL AND l."longitude" IS NOT NULL`);
  }

  if (category) sql.push(Prisma.sql`l."category"::text = ${category}`);
  if (subcategory) sql.push(Prisma.sql`l."subcategory" = ${subcategory}`);
  if (negotiableOnly) sql.push(Prisma.sql`l."isNegotiable" = true`);

  // Mirrors the `AND`-of-`some` shape the Prisma path builds.
  for (const [key, value] of Object.entries(attributes)) {
    sql.push(Prisma.sql`EXISTS (
      SELECT 1 FROM "MarketplaceListingAttribute" a
      WHERE a."listingId" = l."id" AND a."key" = ${key} AND a."value" ILIKE ${value}
    )`);
  }

  if (search) {
    const pattern = `%${search}%`;
    sql.push(Prisma.sql`(l."title" ILIKE ${pattern} OR l."description" ILIKE ${pattern})`);
  }
  if (minPrice !== undefined) sql.push(Prisma.sql`l."price" >= ${minPrice}`);
  if (maxPrice !== undefined) sql.push(Prisma.sql`l."price" <= ${maxPrice}`);
  if (conditions.length > 0) sql.push(Prisma.sql`l."condition"::text = ANY(${conditions})`);
  if (postedWithin) {
    sql.push(Prisma.sql`l."createdAt" >= ${new Date(Date.now() - POSTED_WITHIN_MS[postedWithin])}`);
  }
  if (location) sql.push(Prisma.sql`l."location" ILIKE ${`%${location}%`}`);

  // Bounding box so the (status, latitude, longitude) index can narrow the scan before
  // the exact circle test runs on the computed distance.
  if (radiusKm !== undefined) {
    const latDelta = radiusKm / KM_PER_LAT_DEGREE;
    // Longitude degrees shrink towards the poles; clamp so we never divide by ~0.
    const lngDelta = radiusKm / (KM_PER_LAT_DEGREE * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
    sql.push(Prisma.sql`l."latitude" BETWEEN ${lat - latDelta} AND ${lat + latDelta}`);
    sql.push(Prisma.sql`l."longitude" BETWEEN ${lng - lngDelta} AND ${lng + lngDelta}`);
  }

  return sql;
}

async function findGeoPage(params: BrowseParams & { lat: number; lng: number }) {
  const { lat, lng, radiusKm, sort, limit, offset } = params;

  const orderBy = {
    distance: Prisma.sql`d.distance_km ASC NULLS LAST, d.id DESC`,
    price_asc: Prisma.sql`d.price ASC, d.id DESC`,
    price_desc: Prisma.sql`d.price DESC, d.id DESC`,
    newest: Prisma.sql`d."createdAt" DESC, d.id DESC`,
  }[sort];

  // The distance alias cannot be referenced from the inner WHERE, so the radius test
  // happens in the outer query.
  const radiusFilter = radiusKm !== undefined ? Prisma.sql`WHERE d.distance_km <= ${radiusKm}` : Prisma.empty;

  const rows = await prisma.$queryRaw<{ id: number; distance_km: number | null }[]>`
    SELECT d.id, d.distance_km
    FROM (
      SELECT
        l."id",
        l."price",
        l."createdAt",
        CASE
          WHEN l."latitude" IS NULL OR l."longitude" IS NULL THEN NULL
          ELSE ${EARTH_RADIUS_KM} * acos(LEAST(1, GREATEST(-1,
            cos(radians(${lat})) * cos(radians(l."latitude")) * cos(radians(l."longitude") - radians(${lng}))
            + sin(radians(${lat})) * sin(radians(l."latitude"))
          )))
        END AS distance_km
      FROM "MarketplaceListing" l
      WHERE ${Prisma.join(buildSqlConditions(params), ' AND ')}
    ) d
    ${radiusFilter}
    ORDER BY ${orderBy}
    LIMIT ${limit} OFFSET ${offset}
  `;

  return rows;
}

export async function findBrowseListings(
  params: BrowseParams,
  userId: string | undefined,
): Promise<GetMarketplaceListing[]> {
  if (usesGeo(params)) {
    const rows = await findGeoPage(params);
    if (rows.length === 0) return [];

    const distanceById = new Map(rows.map((row) => [row.id, row.distance_km]));
    const found = await prisma.marketplaceListing.findMany({
      where: { id: { in: rows.map((row) => row.id) } },
      select: selectMarketplaceListing(userId),
    });

    // `findMany` loses the SQL ordering, so replay the order the raw query returned.
    const byId = new Map(found.map((listing) => [listing.id, listing]));
    return Promise.all(
      rows
        .map((row) => byId.get(row.id))
        .filter((listing): listing is NonNullable<typeof listing> => Boolean(listing))
        .map((listing) => toGetMarketplaceListing(listing, distanceById.get(listing.id) ?? null)),
    );
  }

  const found = await prisma.marketplaceListing.findMany({
    where: buildPrismaWhere(params),
    orderBy: buildPrismaOrderBy(params.sort),
    take: params.limit,
    skip: params.offset,
    select: selectMarketplaceListing(userId),
  });

  return Promise.all(found.map((listing) => toGetMarketplaceListing(listing)));
}
