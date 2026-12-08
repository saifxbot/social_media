import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { hasPermission } from '@/lib/admin/rbac';
import { getUserPlaybackSparklines } from '@/lib/analytics/user-playback-sparklines';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { auth, errorResponse } = await requireAdminPermission(req, 'analytics.view');
  if (errorResponse) return errorResponse;
  if (!hasPermission(auth!.admin.adminRole, 'users.view')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id, deletedAt: null },
      select: {
        publicId: true,
        gender: true,
        country: true,
        createdAt: true,
        moderationStatus: true,
        interests: { select: { interestKey: true }, orderBy: { createdAt: 'asc' } },
        UserSegment: { select: { segmentType: true } },
        engagementMetrics: {
          select: {
            lastActiveAt: true,
            isAtRisk: true,
            riskScore: true,
            sessionFrequency7d: true,
            sessionFrequency30d: true,
          },
        },
        contentMetrics: {
          select: {
            categoryAffinity30d: true,
            watchCompletionRate30d: true,
            contentDiversityScore30d: true,
            discoveryRate30d: true,
            computedAt: true,
          },
        },
        watchHistories: {
          select: {
            lastWatchedAt: true,
            progress: true,
            completed: true,
            video: { select: { id: true, title: true, category: true, duration: true } },
          },
          orderBy: { lastWatchedAt: 'desc' },
          take: 10,
        },
        _count: {
          select: {
            followers: true,
            following: true,
            channels: true,
            post: true,
            videos: true,
            comments: true,
            watchLaters: true,
            reports: true,
          },
        },
      },
    });
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const now = new Date();
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 27));
    const [sessions28d, dailySessionRows, durationRows, playbackTrends] = await Promise.all([
      prisma.userSession.count({ where: { userId: id, startTime: { gte: since, lt: now } } }),
      prisma.$queryRaw<Array<{ date: string; count: bigint }>>`
        SELECT to_char("startTime" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date, COUNT(*) AS count
        FROM "UserSession"
        WHERE "userId" = ${id} AND "startTime" >= ${since} AND "startTime" < ${now}
        GROUP BY 1 ORDER BY 1
      `,
      prisma.$queryRaw<Array<{ date: string; averageSeconds: number; totalSeconds: number; sessionCount: number }>>`
        SELECT to_char("startTime" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
               AVG("duration")::float AS "averageSeconds",
               SUM("duration")::float AS "totalSeconds",
               COUNT(*)::int AS "sessionCount"
        FROM "UserSession"
        WHERE "userId" = ${id} AND "startTime" >= ${since} AND "startTime" < ${now}
          AND "duration" IS NOT NULL AND "duration" >= 0 AND "duration" <= 14400
        GROUP BY 1 ORDER BY 1
      `,
      getUserPlaybackSparklines(id, since, now),
    ]);

    const sessionCounts = new Map(dailySessionRows.map((row) => [row.date, Number(row.count)]));
    const dailySessions = Array.from({ length: 28 }, (_, index) => {
      const date = new Date(since);
      date.setUTCDate(date.getUTCDate() + index);
      const key = date.toISOString().slice(0, 10);
      return { date: key, count: sessionCounts.get(key) ?? 0 };
    });

    const completedSessionCount = durationRows.reduce((count, row) => count + row.sessionCount, 0);
    const averageSessionDurationMinutes = completedSessionCount
      ? durationRows.reduce((total, row) => total + row.totalSeconds, 0) / completedSessionCount / 60
      : null;

    return NextResponse.json({
      averageSessionDurationMinutes,
      generatedAt: now.toISOString(),
      user,
      sessions28d,
      dailySessions,
      cardTrends: {
        sessions: dailySessions.map((row) => ({ date: row.date, value: row.count })),
        averageDuration: dailySessions.map((row) => {
          const duration = durationRows.find((item) => item.date === row.date)?.averageSeconds;
          return { date: row.date, value: duration === undefined ? null : Math.round((duration / 60) * 10) / 10 };
        }),
        watchCompletion: playbackTrends?.watchCompletion ?? null,
        contentDiversity: playbackTrends?.contentDiversity ?? null,
      },
    });
  } catch (error) {
    console.error('[admin-users-analytics] Failed to load user:', error);
    return NextResponse.json({ error: 'User analytics unavailable' }, { status: 503 });
  }
}
