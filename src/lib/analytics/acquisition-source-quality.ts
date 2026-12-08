import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const DAY_MS = 86_400_000;
const COHORT_DAYS = 30 as const;
const SIGNUP_DAYS = 7 as const;
const OUTCOME_DAYS = 7 as const;
// Signup can happen at the end of day 7; D7 return occupies days 7–8 after signup.
const MATURITY_DAYS = 15 as const;
const METRIC_KEY = 'acquisition_source_quality';
const ID = /^[A-Za-z0-9_-]{1,128}$/;

type VisitorRow = { aid: string; first_ms: string | number; source: string; campaign: string };
type SignupRow = { uid: string; aid: string; signed_ms: string | number; method: string };
type LinkRow = { uid: string; aid: string; linked_ms: string | number };
type UserRow = { id: string; createdAt: Date };
type ActivationRow = { userId: string; activatedAt: Date };
type ReturnRow = { uid: string };

export type AcquisitionSourceRow = {
  source: string;
  campaign: string;
  visitors: number;
  signups: number;
  signupRate: number | null;
  activated: number;
  activationRate: number | null;
  d7Returned: number;
  d7ReturnRate: number | null;
};

export type AcquisitionSourceQualityMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
  cohortDays: 30;
  signupDays: 7;
  outcomeDays: 7;
  maturityDays: 15;
  partialCoverage: boolean;
  totalVisitors: number;
  totalSignups: number;
  totalActivated: number;
  totalD7Returned: number;
  sources: AcquisitionSourceRow[];
  trackingStartedAt: string | null;
  window: { start: string | null; end: string | null };
};

type Dependencies = {
  readStart: () => Promise<Date | null>;
  readVisitors: (start: Date, end: Date) => Promise<VisitorRow[]>;
  readSignups: (start: Date, end: Date) => Promise<SignupRow[]>;
  readLinks: (ids: string[], start: Date, end: Date) => Promise<LinkRow[]>;
  readUsers: (ids: string[]) => Promise<UserRow[]>;
  readActivations: (ids: string[]) => Promise<ActivationRow[]>;
  readD7Returns: (users: Array<{ id: string; signupAt: Date }>) => Promise<ReturnRow[]>;
};

async function clickHouseRows<T>(sql: string): Promise<T[]> {
  const client = getClickHouseClient();
  if (!client) throw new Error('ClickHouse is not configured');
  const result = await client.query({ query: sql, format: 'JSONEachRow' });
  return (await result.json()) as T[];
}

function timestamp(value: string | number): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0 || String(value).trim() === '')
    throw new Error('Invalid acquisition timestamp');
  return n;
}

function checkedIds(ids: string[]): string {
  if (!ids.every((id) => ID.test(id))) throw new Error('Invalid acquisition user ID');
  return ids.map((id) => "'" + id + "'").join(',');
}

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: METRIC_KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  readVisitors: (start, end) =>
    clickHouseRows<VisitorRow>(
      [
        'SELECT assumeNotNull(anonymous_id) AS aid,',
        '  toUnixTimestamp64Milli(min(timestamp)) AS first_ms,',
        "  argMin(JSONExtractString(properties, 'acquisition_source'), timestamp) AS source,",
        "  argMin(JSONExtractString(properties, 'acquisition_campaign'), timestamp) AS campaign",
        'FROM analytics.events',
        "WHERE event_name = 'PageViewed'",
        "  AND ifNull(user_id, '') = ''",
        "  AND ifNull(anonymous_id, '') != ''",
        '  AND isValidJSON(properties)',
        "  AND JSONExtractString(properties, 'page_path') = '/'",
        '  AND timestamp >= fromUnixTimestamp64Milli(' + start.getTime() + ')',
        '  AND timestamp < fromUnixTimestamp64Milli(' + end.getTime() + ')',
        'GROUP BY aid',
      ].join('\n'),
    ),
  readSignups: (start, end) =>
    clickHouseRows<SignupRow>(
      [
        "SELECT assumeNotNull(user_id) AS uid, ifNull(anonymous_id, '') AS aid,",
        '  toUnixTimestamp64Milli(timestamp) AS signed_ms,',
        "  JSONExtractString(properties, 'signup_method') AS method",
        'FROM analytics.events',
        "WHERE event_name = 'AccountSignedUp'",
        "  AND ifNull(user_id, '') != ''",
        '  AND isValidJSON(properties)',
        "  AND JSONExtractString(properties, 'signup_method') IN ('email', 'google')",
        '  AND timestamp >= fromUnixTimestamp64Milli(' + start.getTime() + ')',
        '  AND timestamp < fromUnixTimestamp64Milli(' + end.getTime() + ')',
      ].join('\n'),
    ),
  readLinks: async (ids, start, end) => {
    if (ids.length === 0) return [];
    const rows: LinkRow[] = [];
    for (let offset = 0; offset < ids.length; offset += 200) {
      rows.push(
        ...(await clickHouseRows<LinkRow>(
          [
            'SELECT assumeNotNull(user_id) AS uid, assumeNotNull(anonymous_id) AS aid,',
            '  toUnixTimestamp64Milli(min(timestamp)) AS linked_ms',
            'FROM analytics.events',
            "WHERE event_name = 'PageViewed'",
            '  AND user_id IN (' + checkedIds(ids.slice(offset, offset + 200)) + ')',
            "  AND ifNull(anonymous_id, '') != ''",
            '  AND timestamp >= fromUnixTimestamp64Milli(' + start.getTime() + ')',
            '  AND timestamp < fromUnixTimestamp64Milli(' + end.getTime() + ')',
            'GROUP BY uid, aid',
          ].join('\n'),
        )),
      );
    }
    return rows;
  },
  readUsers: async (ids) => {
    const rows: UserRow[] = [];
    for (let offset = 0; offset < ids.length; offset += 500) {
      rows.push(
        ...(await prisma.user.findMany({
          where: { id: { in: ids.slice(offset, offset + 500) }, role: 'USER', importSourceId: null },
          select: { id: true, createdAt: true },
        })),
      );
    }
    return rows;
  },
  readActivations: async (ids) => {
    const rows: ActivationRow[] = [];
    for (let offset = 0; offset < ids.length; offset += 500) {
      rows.push(
        ...(await prisma.userActivation.findMany({
          where: { userId: { in: ids.slice(offset, offset + 500) } },
          select: { userId: true, activatedAt: true },
        })),
      );
    }
    return rows;
  },
  readD7Returns: async (users) => {
    const rows: ReturnRow[] = [];
    for (let offset = 0; offset < users.length; offset += 100) {
      const clauses = users.slice(offset, offset + 100).map(({ id, signupAt }) => {
        if (!ID.test(id) || !Number.isFinite(signupAt.getTime())) throw new Error('Invalid return cohort');
        const start = signupAt.getTime() + 7 * DAY_MS;
        return (
          "(user_id = '" +
          id +
          "' AND timestamp >= fromUnixTimestamp64Milli(" +
          start +
          ') AND timestamp < fromUnixTimestamp64Milli(' +
          (start + DAY_MS) +
          '))'
        );
      });
      rows.push(
        ...(await clickHouseRows<ReturnRow>(
          [
            'SELECT DISTINCT assumeNotNull(user_id) AS uid',
            'FROM analytics.events',
            "WHERE event_name = 'PageViewed'",
            '  AND (' + clauses.join(' OR ') + ')',
          ].join('\n'),
        )),
      );
    }
    return rows;
  },
};

function ratio(numerator: number, denominator: number): number | null {
  return denominator ? Math.round((numerator / denominator) * 10000) / 10000 : null;
}

function sourceToken(value: string, fallback: string): string {
  return /^[a-z0-9][a-z0-9._-]{0,63}$/.test(value) ? value : fallback;
}

/** First anonymous landing touch; account outcomes use the verified signup time. */
export async function getAcquisitionSourceQuality(
  now: Date = new Date(),
  deps: Dependencies = defaultDependencies,
): Promise<AcquisitionSourceQualityMetric> {
  const empty: AcquisitionSourceQualityMetric = {
    available: false,
    status: 'unavailable',
    cohortDays: COHORT_DAYS,
    signupDays: SIGNUP_DAYS,
    outcomeDays: OUTCOME_DAYS,
    maturityDays: MATURITY_DAYS,
    partialCoverage: false,
    totalVisitors: 0,
    totalSignups: 0,
    totalActivated: 0,
    totalD7Returned: 0,
    sources: [],
    trackingStartedAt: null,
    window: { start: null, end: null },
  };
  try {
    if (!Number.isFinite(now.getTime())) return empty;
    const startedAt = await deps.readStart();
    if (!startedAt) return { ...empty, status: 'not_armed' };
    if (!Number.isFinite(startedAt.getTime()) || startedAt > now) return empty;
    const end = new Date(now.getTime() - MATURITY_DAYS * DAY_MS);
    const fullStart = new Date(end.getTime() - COHORT_DAYS * DAY_MS);
    const start = new Date(Math.max(fullStart.getTime(), startedAt.getTime()));
    const trackingStartedAt = startedAt.toISOString();
    if (start >= end) return { ...empty, status: 'collecting', trackingStartedAt };
    const visitors = await deps.readVisitors(start, end);
    const byAid = new Map<string, { first: number; source: string; campaign: string }>();
    const groups = new Map<string, AcquisitionSourceRow>();
    const group = (source: string, campaign: string): AcquisitionSourceRow => {
      const key = source + '\0' + campaign;
      let row = groups.get(key);
      if (!row) {
        row = {
          source,
          campaign,
          visitors: 0,
          signups: 0,
          signupRate: null,
          activated: 0,
          activationRate: null,
          d7Returned: 0,
          d7ReturnRate: null,
        };
        groups.set(key, row);
      }
      return row;
    };
    for (const row of visitors) {
      const first = timestamp(row.first_ms);
      if (
        typeof row.aid !== 'string' ||
        !row.aid ||
        first < start.getTime() ||
        first >= end.getTime() ||
        byAid.has(row.aid)
      )
        throw new Error('Invalid visitor cohort');
      const source = sourceToken(row.source, 'unknown');
      const campaign = sourceToken(row.campaign, '');
      byAid.set(row.aid, { first, source, campaign });
      group(source, campaign).visitors++;
    }
    const window = { start: start.toISOString(), end: end.toISOString() };
    if (visitors.length === 0)
      return {
        ...empty,
        available: true,
        status: 'ready',
        partialCoverage: start > fullStart,
        trackingStartedAt,
        window,
      };
    const signups = await deps.readSignups(start, now);
    for (const row of signups) {
      if (
        !ID.test(row.uid) ||
        typeof row.aid !== 'string' ||
        (row.method !== 'email' && row.method !== 'google') ||
        timestamp(row.signed_ms) < start.getTime() ||
        timestamp(row.signed_ms) >= now.getTime()
      )
        throw new Error('Invalid signup event');
    }
    const userIds = [...new Set(signups.map((row) => row.uid))];
    const googleIds = [...new Set(signups.filter((row) => row.method === 'google' && !row.aid).map((row) => row.uid))];
    const [links, users] = await Promise.all([deps.readLinks(googleIds, start, now), deps.readUsers(userIds)]);
    const linksByUser = new Map<string, LinkRow[]>();
    for (const link of links) {
      if (
        !ID.test(link.uid) ||
        typeof link.aid !== 'string' ||
        !link.aid ||
        timestamp(link.linked_ms) < start.getTime() ||
        timestamp(link.linked_ms) >= now.getTime()
      )
        throw new Error('Invalid browser link');
      const list = linksByUser.get(link.uid) ?? [];
      list.push(link);
      linksByUser.set(link.uid, list);
    }
    const usersById = new Map<string, UserRow>();
    for (const user of users) {
      if (
        !ID.test(user.id) ||
        !userIds.includes(user.id) ||
        !Number.isFinite(user.createdAt.getTime()) ||
        usersById.has(user.id)
      )
        throw new Error('Invalid signup account');
      usersById.set(user.id, user);
    }
    const candidates: Array<{ aid: string; uid: string; signupAt: Date; first: number }> = [];
    for (const event of signups) {
      const user = usersById.get(event.uid);
      if (!user) continue;
      const signedAt = timestamp(event.signed_ms);
      const aids = event.aid
        ? [event.aid]
        : (linksByUser.get(event.uid) ?? [])
            .filter(
              (link) =>
                timestamp(link.linked_ms) >= signedAt && timestamp(link.linked_ms) < signedAt + SIGNUP_DAYS * DAY_MS,
            )
            .map((link) => link.aid);
      for (const aid of aids) {
        const visitor = byAid.get(aid);
        if (
          !visitor ||
          signedAt < visitor.first ||
          signedAt >= visitor.first + SIGNUP_DAYS * DAY_MS ||
          user.createdAt.getTime() < visitor.first ||
          user.createdAt.getTime() >= visitor.first + SIGNUP_DAYS * DAY_MS
        )
          continue;
        candidates.push({ aid, uid: user.id, signupAt: user.createdAt, first: visitor.first });
      }
    }
    candidates.sort(
      (a, b) => a.first - b.first || a.signupAt.getTime() - b.signupAt.getTime() || a.aid.localeCompare(b.aid),
    );
    const chosen: typeof candidates = [];
    const selectedUsers = new Set<string>();
    const selectedVisitors = new Set<string>();
    for (const candidate of candidates) {
      if (selectedUsers.has(candidate.uid) || selectedVisitors.has(candidate.aid)) continue;
      selectedUsers.add(candidate.uid);
      selectedVisitors.add(candidate.aid);
      chosen.push(candidate);
    }
    const activationRows = await deps.readActivations(chosen.map((item) => item.uid));
    const activationByUser = new Map<string, number>();
    for (const row of activationRows) {
      if (
        !selectedUsers.has(row.userId) ||
        !Number.isFinite(row.activatedAt.getTime()) ||
        activationByUser.has(row.userId)
      )
        throw new Error('Invalid activation result');
      activationByUser.set(row.userId, row.activatedAt.getTime());
    }
    const returnRows = await deps.readD7Returns(chosen.map((item) => ({ id: item.uid, signupAt: item.signupAt })));
    const returned = new Set<string>();
    for (const row of returnRows) {
      if (!selectedUsers.has(row.uid) || returned.has(row.uid)) throw new Error('Invalid D7 return result');
      returned.add(row.uid);
    }
    let totalActivated = 0;
    for (const candidate of chosen) {
      const visitor = byAid.get(candidate.aid)!;
      const bucket = group(visitor.source, visitor.campaign);
      bucket.signups++;
      const activationAt = activationByUser.get(candidate.uid);
      if (
        activationAt !== undefined &&
        activationAt >= candidate.signupAt.getTime() &&
        activationAt < candidate.signupAt.getTime() + OUTCOME_DAYS * DAY_MS
      ) {
        bucket.activated++;
        totalActivated++;
      }
      if (returned.has(candidate.uid)) bucket.d7Returned++;
    }
    const sources = [...groups.values()]
      .map((row) => ({
        ...row,
        signupRate: ratio(row.signups, row.visitors),
        activationRate: ratio(row.activated, row.signups),
        d7ReturnRate: ratio(row.d7Returned, row.signups),
      }))
      .sort(
        (a, b) => b.visitors - a.visitors || a.source.localeCompare(b.source) || a.campaign.localeCompare(b.campaign),
      );
    return {
      available: true,
      status: 'ready',
      cohortDays: COHORT_DAYS,
      signupDays: SIGNUP_DAYS,
      outcomeDays: OUTCOME_DAYS,
      maturityDays: MATURITY_DAYS,
      partialCoverage: start > fullStart,
      totalVisitors: visitors.length,
      totalSignups: chosen.length,
      totalActivated,
      totalD7Returned: returned.size,
      sources,
      trackingStartedAt,
      window,
    };
  } catch (error) {
    console.error('[acquisition-source-quality] Query unavailable:', error);
    return empty;
  }
}
