import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware';
import prisma from '@/lib/prisma/prisma';

export const dynamic = 'force-dynamic';

/**
 * GET /api/analytics/admin/persona
 * Aggregates UserContentMetrics across all users for the Persona Distribution dashboard.
 * Admin only.
 */
export async function GET(_req: NextRequest) {
  try {
    const authResult = await requireAuth(_req, 'analytics.view');
    if (!authResult.success) {
      const status = authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401;
      return NextResponse.json({ error: authResult.error!.message }, { status });
    }

    const [allMetrics, totalUsers] = await Promise.all([
      prisma.userContentMetrics.findMany({
        select: {
          consumptionStyle: true,
          sessionIntent: true,
          sessionIntentDistribution: true,
          categoryAffinity30d: true,
          watchCompletionRate30d: true,
          skipRate30d: true,
          contentDiversityScore30d: true,
          discoveryRate30d: true,
          interactionDensity30d: true,
          creatorLoyalty30d: true,
        },
      }),
      prisma.user.count(),
    ]);

    const usersWithMetrics = allMetrics.length;

    // ── 1. Consumption style distribution ────────────────────────────────────
    const styleCount: Record<string, number> = {};
    for (const m of allMetrics) {
      for (const style of m.consumptionStyle) {
        styleCount[style] = (styleCount[style] || 0) + 1;
      }
    }
    const consumptionStyleDistribution = Object.entries(styleCount)
      .map(([style, count]) => ({
        // NOTE: never name this field `style` — Recharts spreads each data row's
        // fields onto the underlying SVG element's props, and `style` collides
        // with the DOM `style` attribute (which must be an object, not a string).
        label: style.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
        rawStyle: style,
        count,
        pct: usersWithMetrics > 0 ? Math.round((count / usersWithMetrics) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    // ── 2. Session intent distribution (averaged across all users) ────────────
    const intentTotals: Record<string, number> = { quick: 0, casual: 0, deep_dive: 0, binge: 0 };
    let intentCount = 0;
    for (const m of allMetrics) {
      if (!m.sessionIntentDistribution) continue;
      const dist = m.sessionIntentDistribution as Record<string, number>;
      for (const [k, v] of Object.entries(dist)) {
        if (k in intentTotals) intentTotals[k] += v;
      }
      intentCount++;
    }
    const sessionIntentDistribution = Object.entries(intentTotals).map(([intent, total]) => ({
      intent: intent.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
      rawIntent: intent,
      avg: intentCount > 0 ? Math.round((total / intentCount) * 1000) / 1000 : 0,
    }));

    // ── 3. Top categories by average affinity across all users ────────────────
    const categoryTotals: Record<string, { total: number; count: number }> = {};
    for (const m of allMetrics) {
      if (!m.categoryAffinity30d) continue;
      const aff = m.categoryAffinity30d as Record<string, number>;
      for (const [cat, pct] of Object.entries(aff)) {
        if (!categoryTotals[cat]) categoryTotals[cat] = { total: 0, count: 0 };
        categoryTotals[cat].total += pct;
        categoryTotals[cat].count++;
      }
    }
    const topCategories = Object.entries(categoryTotals)
      .map(([category, { total, count }]) => ({
        category,
        avgAffinity: Math.round((total / count) * 1000) / 1000,
        userCount: count,
      }))
      .sort((a, b) => b.avgAffinity - a.avgAffinity)
      .slice(0, 7);

    // ── 4. Platform-wide averages ─────────────────────────────────────────────
    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    const round2 = (n: number) => Math.round(n * 100) / 100;

    const platformAverages = {
      watchCompletionRate: round2(avg(allMetrics.map((m) => m.watchCompletionRate30d))),
      skipRate: round2(avg(allMetrics.map((m) => m.skipRate30d))),
      contentDiversityScore: round2(avg(allMetrics.map((m) => m.contentDiversityScore30d))),
      discoveryRate: round2(avg(allMetrics.map((m) => m.discoveryRate30d))),
      interactionDensity: round2(avg(allMetrics.map((m) => m.interactionDensity30d))),
      creatorLoyalty: round2(avg(allMetrics.map((m) => m.creatorLoyalty30d))),
    };

    return NextResponse.json({
      coverage: { usersWithMetrics, totalUsers },
      consumptionStyleDistribution,
      sessionIntentDistribution,
      topCategories,
      platformAverages,
    });
  } catch (error) {
    console.error('[persona] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
