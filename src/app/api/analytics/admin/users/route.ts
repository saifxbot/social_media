import { NextRequest, NextResponse } from 'next/server';
import { Gender, Prisma, UserSegmentType } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { hasPermission } from '@/lib/admin/rbac';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;
const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function series(start: Date, days: number, counts: Map<string, number>, missingAsNull = false) {
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    return { date: key, value: counts.get(key) ?? (missingAsNull ? null : 0) };
  });
}
const ALLOWED_DAYS = new Set([7, 30, 90]);
const ALLOWED_AGES = new Set(['18-24', '25-34', '35-44', '45-54', '55+']);
const ALLOWED_PERSONAS = new Set(Object.values(UserSegmentType));

function ageRange(value: string, now: Date): { gte?: Date; lt: Date } | undefined {
  if (!ALLOWED_AGES.has(value)) return undefined;
  const [minimum, maximum]: [number, number | null] =
    value === '55+' ? [55, null] : (value.split('-').map(Number) as [number, number]);
  const latestBirth = new Date(Date.UTC(now.getUTCFullYear() - minimum, now.getUTCMonth(), now.getUTCDate() + 1));
  if (maximum === null) return { lt: latestBirth };
  const earliestBirth = new Date(Date.UTC(now.getUTCFullYear() - maximum - 1, now.getUTCMonth(), now.getUTCDate() + 1));
  return { gte: earliestBirth, lt: latestBirth };
}

function ageInYears(birthDate: Date | null, now: Date): number | null {
  if (!birthDate) return null;
  let years = now.getUTCFullYear() - birthDate.getUTCFullYear();
  if (
    now.getUTCMonth() < birthDate.getUTCMonth() ||
    (now.getUTCMonth() === birthDate.getUTCMonth() && now.getUTCDate() < birthDate.getUTCDate())
  ) {
    years--;
  }
  return years;
}

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'analytics.view');
  if (errorResponse) return errorResponse;
  if (!hasPermission(auth!.admin.adminRole, 'users.view')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const params = req.nextUrl.searchParams;
    const requestedDays = Number(params.get('days') ?? 30);
    const days = ALLOWED_DAYS.has(requestedDays) ? requestedDays : 30;
    const requestedPage = Number(params.get('page') ?? 1);
    const page = Number.isSafeInteger(requestedPage) ? Math.max(1, Math.min(requestedPage, 100000)) : 1;
    const now = new Date();
    const windowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + 1));
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000);
    const search = (params.get('search') ?? '').trim().slice(0, 100);
    const country = (params.get('country') ?? '').trim().slice(0, 100);
    const interest = (params.get('interest') ?? '').trim().slice(0, 100);
    const gender = params.get('gender') ?? '';
    const persona = params.get('persona') ?? '';
    const age = params.get('age') ?? '';
    const risk = params.get('risk') ?? '';

    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (search) {
      where.OR = UUID_PATTERN.test(search) ? [{ publicId: search.toLowerCase() }] : [];
    }
    if (country) where.country = { equals: country, mode: 'insensitive' };
    if (gender === Gender.MALE || gender === Gender.FEMALE) where.gender = gender;
    if (interest) where.interests = { some: { interestKey: { contains: interest, mode: 'insensitive' } } };
    if (ALLOWED_PERSONAS.has(persona as UserSegmentType)) {
      where.UserSegment = { is: { segmentType: persona as UserSegmentType } };
    }
    if (risk === 'at-risk') where.engagementMetrics = { is: { isAtRisk: true } };
    const birthDate = ageRange(age, now);
    if (birthDate) where.birthDate = birthDate;

    const [
      registeredUsers,
      activeRows,
      channelOwnerRows,
      atRiskUsers,
      matchingUsers,
      users,
      signupRows,
      dailyActiveRows,
      approvalRows,
      riskSnapshots,
    ] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(DISTINCT s."userId") AS count
          FROM "UserSession" s JOIN "User" u ON u.id = s."userId"
          WHERE s."startTime" >= ${windowStart} AND s."startTime" < ${now} AND u."deletedAt" IS NULL
        `,
      prisma.$queryRaw<Array<{ count: bigint }>>`
          SELECT COUNT(DISTINCT c."userId") AS count
          FROM "ChannelRequest" c JOIN "User" u ON u.id = c."userId"
          WHERE c.status = 'APPROVED' AND u."deletedAt" IS NULL
        `,
      prisma.userEngagementMetrics.count({ where: { isAtRisk: true, user: { deletedAt: null } } }),
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          publicId: true,
          gender: true,
          birthDate: true,
          country: true,
          createdAt: true,
          interests: { select: { interestKey: true }, take: 3, orderBy: { createdAt: 'asc' } },
          UserSegment: { select: { segmentType: true } },
          engagementMetrics: { select: { isAtRisk: true } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.$queryRaw<Array<{ date: string; count: bigint }>>`
          SELECT to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, COUNT(*) AS count
          FROM "User"
          WHERE "createdAt" >= ${windowStart} AND "createdAt" < ${now} AND "deletedAt" IS NULL
          GROUP BY 1 ORDER BY 1
        `,
      prisma.$queryRaw<Array<{ date: string; count: bigint }>>`
          SELECT to_char(s."startTime" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
                 COUNT(DISTINCT s."userId") AS count
          FROM "UserSession" s JOIN "User" u ON u.id = s."userId"
          WHERE s."startTime" >= ${windowStart} AND s."startTime" < ${now}
            AND u."deletedAt" IS NULL
          GROUP BY 1 ORDER BY 1
        `,
      prisma.$queryRaw<Array<{ date: string; count: bigint }>>`
          SELECT to_char(c."reviewedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
                 COUNT(DISTINCT c."userId") AS count
          FROM "ChannelRequest" c JOIN "User" u ON u.id = c."userId"
          WHERE c.status = 'APPROVED' AND c."reviewedAt" >= ${windowStart}
            AND c."reviewedAt" < ${now} AND u."deletedAt" IS NULL
          GROUP BY 1 ORDER BY 1
        `,
      prisma.userAtRiskDailySnapshot.findMany({
        where: { date: { gte: windowStart } },
        select: { date: true, count: true },
      }),
    ]);

    const ids = users.map((user) => user.id);
    const sessionRows = ids.length
      ? await prisma.userSession.groupBy({
          by: ['userId'],
          where: { userId: { in: ids }, startTime: { gte: sevenDaysAgo, lt: now } },
          _count: { _all: true },
          _max: { startTime: true },
        })
      : [];
    const sessionsByUser = new Map(sessionRows.map((row) => [row.userId, row]));
    const signupByDate = new Map(signupRows.map((row) => [row.date, Number(row.count)]));
    const registrationTrend = Array.from({ length: days }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + index + 1));
      const key = date.toISOString().slice(0, 10);
      return { date: key, newUsers: signupByDate.get(key) ?? 0 };
    });

    return NextResponse.json({
      generatedAt: now.toISOString(),
      days,
      summary: {
        registeredUsers,
        activeUsers: Number(activeRows[0]?.count ?? 0),
        approvedChannelOwners: Number(channelOwnerRows[0]?.count ?? 0),
        atRiskUsers,
      },
      registrationTrend,
      summaryTrends: {
        registrations: series(windowStart, days, new Map(signupRows.map((row) => [row.date, Number(row.count)]))),
        dailyActiveUsers: series(
          windowStart,
          days,
          new Map(dailyActiveRows.map((row) => [row.date, Number(row.count)])),
        ),
        approvedOwners: series(windowStart, days, new Map(approvalRows.map((row) => [row.date, Number(row.count)]))),
        atRiskUsers: series(
          windowStart,
          days,
          new Map(riskSnapshots.map((row) => [row.date.toISOString().slice(0, 10), row.count])),
          true,
        ),
      },
      users: users.map((user) => ({
        id: user.id,
        publicId: user.publicId,
        gender: user.gender,
        age: ageInYears(user.birthDate, now),
        country: user.country,
        createdAt: user.createdAt,
        interests: user.interests.map((item) => item.interestKey),
        persona: user.UserSegment?.segmentType ?? null,
        atRisk: user.engagementMetrics?.isAtRisk ?? false,
        sessions7d: sessionsByUser.get(user.id)?._count._all ?? 0,
        lastSessionAt: sessionsByUser.get(user.id)?._max.startTime ?? null,
      })),
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total: matchingUsers,
        totalPages: Math.ceil(matchingUsers / PAGE_SIZE),
      },
    });
  } catch (error) {
    console.error('[admin-users-analytics] Failed to load users:', error);
    return NextResponse.json({ error: 'Users analytics unavailable' }, { status: 503 });
  }
}
