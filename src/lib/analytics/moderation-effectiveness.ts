import prisma from '@/lib/prisma/prisma';

export interface ModerationEffectivenessRow {
  reviewedReports: number | bigint;
  enforcementActions: number | bigint;
  decidedAppeals: number | bigint;
  overturnedAppeals: number | bigint;
  actionedReports: number | bigint;
  medianTimeToActionHours: number | null;
  p95TimeToActionHours: number | null;
}

export interface ModerationEffectivenessMetrics {
  reportsReviewed: number;
  enforcementActions: number;
  moderationActionRate: number | null;
  appealsDecided: number;
  appealsOverturned: number;
  appealOverturnRate: number | null;
  reportsWithMeasuredActionTime: number;
  medianTimeToActionHours: number | null;
  p95TimeToActionHours: number | null;
  window: { start: string; end: string };
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function toRate(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : round4(numerator / denominator);
}

function toNullableNumber(value: number | null): number | null {
  return value === null || !Number.isFinite(Number(value)) ? null : round4(Number(value));
}

export function buildModerationEffectivenessMetrics(
  row: ModerationEffectivenessRow,
  start: Date,
  end: Date,
): ModerationEffectivenessMetrics {
  const reportsReviewed = Number(row.reviewedReports);
  const enforcementActions = Number(row.enforcementActions);
  const appealsDecided = Number(row.decidedAppeals);
  const appealsOverturned = Number(row.overturnedAppeals);

  return {
    reportsReviewed,
    enforcementActions,
    moderationActionRate: toRate(enforcementActions, reportsReviewed),
    appealsDecided,
    appealsOverturned,
    appealOverturnRate: toRate(appealsOverturned, appealsDecided),
    reportsWithMeasuredActionTime: Number(row.actionedReports),
    medianTimeToActionHours: toNullableNumber(row.medianTimeToActionHours),
    p95TimeToActionHours: toNullableNumber(row.p95TimeToActionHours),
    window: { start: start.toISOString(), end: end.toISOString() },
  };
}

export async function getModerationEffectivenessMetrics(
  start: Date,
  end: Date,
): Promise<ModerationEffectivenessMetrics> {
  const rows = await prisma.$queryRaw<ModerationEffectivenessRow[]>`
    WITH reviewed_reports AS (
      SELECT id, "targetType", "targetId", "createdAt", "reviewedAt"
      FROM "Report"
      WHERE status IN ('RESOLVED', 'DISMISSED')
        AND "reviewedAt" >= ${start}
        AND "reviewedAt" < ${end}
    ),
    enforcement_actions AS (
      SELECT id, "targetType", "targetId", "createdAt"
      FROM "ModerationAction"
      WHERE "actionType" IN (
        'HIDE_CONTENT',
        'DELETE_CONTENT',
        'WARN_USER',
        'SUSPEND_USER',
        'BAN_USER'
      )
        AND "createdAt" >= ${start}
        AND "createdAt" < ${end}
    ),
    decided_appeals AS (
      SELECT status
      FROM "Appeal"
      WHERE status IN ('UPHELD', 'MODIFIED', 'REVERSED')
        AND "reviewedAt" >= ${start}
        AND "reviewedAt" < ${end}
    ),
    report_action_times AS (
      SELECT
        report.id,
        EXTRACT(EPOCH FROM (action."createdAt" - report."createdAt")) / 3600.0 AS hours
      FROM reviewed_reports report
      INNER JOIN LATERAL (
        SELECT enforcement."createdAt"
        FROM "ModerationAction" enforcement
        WHERE enforcement."targetType" = report."targetType"
          AND enforcement."targetId" = report."targetId"
          AND enforcement."actionType" IN (
            'HIDE_CONTENT',
            'DELETE_CONTENT',
            'WARN_USER',
            'SUSPEND_USER',
            'BAN_USER'
          )
          AND enforcement."createdAt" >= report."createdAt"
          AND enforcement."createdAt" <= report."reviewedAt"
        ORDER BY enforcement."createdAt" ASC
        LIMIT 1
      ) action ON TRUE
    )
    SELECT
      (SELECT COUNT(*) FROM reviewed_reports) AS "reviewedReports",
      (SELECT COUNT(*) FROM enforcement_actions) AS "enforcementActions",
      (SELECT COUNT(*) FROM decided_appeals) AS "decidedAppeals",
      (SELECT COUNT(*) FROM decided_appeals WHERE status = 'REVERSED') AS "overturnedAppeals",
      COUNT(*) AS "actionedReports",
      PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY hours)::float AS "medianTimeToActionHours",
      PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY hours)::float AS "p95TimeToActionHours"
    FROM report_action_times
  `;

  const row = rows[0] ?? {
    reviewedReports: 0,
    enforcementActions: 0,
    decidedAppeals: 0,
    overturnedAppeals: 0,
    actionedReports: 0,
    medianTimeToActionHours: null,
    p95TimeToActionHours: null,
  };

  return buildModerationEffectivenessMetrics(row, start, end);
}
