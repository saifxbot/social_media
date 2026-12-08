import prisma from '@/lib/prisma/prisma';

export const NIGHTLY_JOBS = ['video_analytics', 'user_metrics', 'retention_metrics'] as const;
export type NightlyJob = (typeof NIGHTLY_JOBS)[number];

const STALE_AFTER_HOURS = 36;
const HOUR_MS = 60 * 60 * 1000;

type Completion = { dataThrough: Date; completedAt: Date } | null;
type ReadCompletions = (jobKey: NightlyJob) => Promise<Completion>;

const readCompletions: ReadCompletions = async (jobKey) =>
  prisma.analyticsJobCompletion.findFirst({
    where: { jobKey },
    orderBy: { dataThrough: 'desc' },
    select: { dataThrough: true, completedAt: true },
  });

export type JobFreshness = {
  status: 'fresh' | 'stale' | 'unavailable';
  dataThrough: string | null;
  completedAt: string | null;
  ageHours: number | null;
};

export type DashboardFreshness = {
  available: boolean;
  status: 'fresh' | 'stale' | 'unavailable';
  oldestDataThrough: string | null;
  ageHours: number | null;
  staleAfterHours: typeof STALE_AFTER_HOURS;
  jobs: Record<NightlyJob, JobFreshness>;
};

const unavailableJob = (): JobFreshness => ({
  status: 'unavailable',
  dataThrough: null,
  completedAt: null,
  ageHours: null,
});

const unavailable = (): DashboardFreshness => ({
  available: false,
  status: 'unavailable',
  oldestDataThrough: null,
  ageHours: null,
  staleAfterHours: STALE_AFTER_HOURS,
  jobs: {
    video_analytics: unavailableJob(),
    user_metrics: unavailableJob(),
    retention_metrics: unavailableJob(),
  },
});

/** Freshness of the three nightly, aggregation-backed dashboard data sources. */
export async function getDashboardFreshness(
  now: Date = new Date(),
  read: ReadCompletions = readCompletions,
): Promise<DashboardFreshness> {
  const result = unavailable();
  try {
    if (!Number.isFinite(now.getTime())) throw new Error('Invalid report time');
    const rows = await Promise.all(NIGHTLY_JOBS.map((job) => read(job)));
    for (let i = 0; i < NIGHTLY_JOBS.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const through = row.dataThrough.getTime();
      const completed = row.completedAt.getTime();
      if (!Number.isFinite(through) || !Number.isFinite(completed) || through > completed || through > now.getTime()) {
        throw new Error('Invalid analytics job completion timestamp');
      }
      const rawAgeHours = (now.getTime() - through) / HOUR_MS;
      const ageHours = Math.round(rawAgeHours * 10) / 10;
      result.jobs[NIGHTLY_JOBS[i]] = {
        status: rawAgeHours > STALE_AFTER_HOURS ? 'stale' : 'fresh',
        dataThrough: row.dataThrough.toISOString(),
        completedAt: row.completedAt.toISOString(),
        ageHours,
      };
    }

    const recorded = NIGHTLY_JOBS.map((job) => result.jobs[job]);
    if (recorded.some((job) => job.status === 'unavailable')) return result;

    const oldest = recorded.reduce((min, job) => (job.dataThrough! < min.dataThrough! ? job : min));
    return {
      ...result,
      available: true,
      status: recorded.some((job) => job.status === 'stale') ? 'stale' : 'fresh',
      oldestDataThrough: oldest.dataThrough,
      ageHours: oldest.ageHours,
    };
  } catch (error) {
    console.error('[dashboard-freshness] Query unavailable:', error);
    return unavailable();
  }
}
