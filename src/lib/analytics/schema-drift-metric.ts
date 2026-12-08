import prisma from '@/lib/prisma/prisma';
import { SCHEMA_DRIFT_BASELINE } from './schema-drift';

const WINDOW_DAYS = 7;
const STALE_AFTER_MS = 15 * 60 * 1000;

type RecordedCheck = {
  checkedAt: Date;
  clickhouseAvailable: boolean;
  kafkaAvailable: boolean;
  kafkaMessagesChecked: number;
  findings: { source: string; fingerprint: string; detail: string }[];
};

export type SchemaDriftMetric = {
  status: 'unavailable' | 'stale' | 'collecting' | 'ready';
  periodDays: typeof WINDOW_DAYS;
  baselineVersion: typeof SCHEMA_DRIFT_BASELINE;
  incidentCount: number | null;
  kafkaMessagesChecked: number;
  lastCheckedAt: string | null;
  findings: { source: string; detail: string }[];
};

const empty = (): SchemaDriftMetric => ({
  status: 'unavailable',
  periodDays: WINDOW_DAYS,
  baselineVersion: SCHEMA_DRIFT_BASELINE,
  incidentCount: null,
  kafkaMessagesChecked: 0,
  lastCheckedAt: null,
  findings: [],
});

/** One incident per distinct deviation signature seen in the rolling window. */
export function summarizeSchemaDrift(checks: RecordedCheck[], now: Date): SchemaDriftMetric {
  const result = empty();
  if (!Number.isFinite(now.getTime()) || checks.length === 0) return result;
  const start = now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const recent = checks.filter((check) => {
    const time = check.checkedAt.getTime();
    return Number.isFinite(time) && time >= start && time <= now.getTime();
  });
  if (recent.length === 0) return result;
  recent.sort((a, b) => b.checkedAt.getTime() - a.checkedAt.getTime());
  const latest = recent[0];
  result.lastCheckedAt = latest.checkedAt.toISOString();
  if (now.getTime() - latest.checkedAt.getTime() > STALE_AFTER_MS) {
    result.status = 'stale';
    return result;
  }
  if (!latest.clickhouseAvailable || !latest.kafkaAvailable) return result;

  const samples = recent.reduce((sum, check) => sum + check.kafkaMessagesChecked, 0);
  if (!Number.isSafeInteger(samples) || samples < 0) return result;
  result.kafkaMessagesChecked = samples;
  if (samples === 0) {
    result.status = 'collecting';
    return result;
  }

  const distinct = new Map<string, { source: string; detail: string }>();
  for (const check of recent) {
    if (!check.clickhouseAvailable && !check.kafkaAvailable) continue;
    for (const item of check.findings) {
      if (item.source === 'clickhouse' && !check.clickhouseAvailable) continue;
      if (item.source === 'kafka_payload' && !check.kafkaAvailable) continue;
      distinct.set(`${item.source}:${item.fingerprint}`, { source: item.source, detail: item.detail });
    }
  }
  result.status = 'ready';
  result.incidentCount = distinct.size;
  result.findings = [...distinct.values()].slice(0, 10);
  return result;
}

export async function getSchemaDriftMetric(now: Date = new Date()): Promise<SchemaDriftMetric> {
  try {
    const start = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const checks = await prisma.analyticsSchemaDriftCheck.findMany({
      where: { baselineVersion: SCHEMA_DRIFT_BASELINE, checkedAt: { gte: start, lte: now } },
      orderBy: { checkedAt: 'desc' },
      select: {
        checkedAt: true,
        clickhouseAvailable: true,
        kafkaAvailable: true,
        kafkaMessagesChecked: true,
        findings: { select: { source: true, fingerprint: true, detail: true } },
      },
    });
    return summarizeSchemaDrift(checks, now);
  } catch (error) {
    console.error('[schema-drift] Metric unavailable:', error);
    return empty();
  }
}
