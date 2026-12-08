import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
import { requireAuth } from '@/lib/middleware';
import {
  getActiveUserTrend,
  getAvgSessionDuration,
  getTopFeatures,
  getEngagementTrend,
  getAtRiskUsers,
} from '@/lib/analytics/queries';
import prisma from '@/lib/prisma/prisma';
import { getConversationDepthMetrics } from '@/lib/analytics/conversation-depth';
import { getZeroResultSearchMetric } from '@/lib/analytics/zero-result-search';
import { getSearchResultCtrMetric } from '@/lib/analytics/search-result-ctr';
import { getSearchSuccessRateMetric } from '@/lib/analytics/search-success-rate';
import { getEngagedSessionRate } from '@/lib/analytics/engaged-session-rate';
import { getNotificationReengagementMetric } from '@/lib/analytics/notification-reengagement';
import { getCrashFreeSessionsMetric } from '@/lib/analytics/crash-free-sessions';
import { getFollowUnfollowRates } from '@/lib/analytics/follow-unfollow-rates';

/**
 * GET /api/analytics/engagement
 * Get engagement analytics (admin only)
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuth(req, 'analytics.view');
    if (!authResult.success) {
      const status = authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401;
      return NextResponse.json({ error: authResult.error!.message }, { status });
    }

    const { searchParams } = new URL(req.url);
    const requestedDays = Number(searchParams.get('days') || '30');
    if (requestedDays !== 7 && requestedDays !== 30 && requestedDays !== 90) {
      return NextResponse.json({ error: 'days must be 7, 30, or 90' }, { status: 400 });
    }
    const days = requestedDays;

    // Fetch all analytics data in parallel
    const [
      activeUserTrend,
      avgSessionDuration,
      topFeatures,
      engagementTrend,
      atRiskUsers,
      totalUsers,
      totalSessions,
      conversationDepth,
      zeroResultSearch,
      searchResultCtr,
      searchSuccessRate,
      engagedSessionRate,
      notificationReengagement,
      crashFreeSessions,
      followUnfollowRates,
    ] = await Promise.all([
      getActiveUserTrend(days),
      getAvgSessionDuration(days),
      getTopFeatures(10, days),
      getEngagementTrend(days),
      getAtRiskUsers(20),
      prisma.user.count(),
      prisma.userSession.count(),
      getConversationDepthMetrics(),
      getZeroResultSearchMetric(),
      getSearchResultCtrMetric(),
      getSearchSuccessRateMetric(),
      getEngagedSessionRate(),
      getNotificationReengagementMetric(),
      getCrashFreeSessionsMetric(),
      getFollowUnfollowRates(),
    ]);

    const latest = activeUserTrend.at(-1) ?? { dau: 0, wau: 0, mau: 0 };
    const { dau, wau, mau } = latest;

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      trendDays: days,
      overview: {
        dau,
        wau,
        mau,
        totalUsers,
        totalSessions,
        avgSessionDuration: Math.round(avgSessionDuration),
        dauMauRatio: mau > 0 ? ((dau / mau) * 100).toFixed(1) : '0',
        wauMauRatio: mau > 0 ? ((wau / mau) * 100).toFixed(1) : '0',
      },
      topFeatures,
      engagementTrend,
      activeUserTrend,
      conversationDepth,
      zeroResultSearch,
      searchResultCtr,
      searchSuccessRate,
      engagedSessionRate,
      notificationReengagement,
      crashFreeSessions,
      followUnfollowRates,
      atRiskUsers: atRiskUsers.map((u) => ({
        userId: u.userId,
        username: u.user.username,
        email: u.user.email,
        name: u.user.name,
        riskScore: u.riskScore,
        daysSinceLastActive: u.daysSinceLastActive,
        totalPageViews: u.totalPageViews,
        avgSessionDuration: u.avgSessionDuration,
      })),
    });
  } catch (error) {
    console.error('Error fetching engagement analytics:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
