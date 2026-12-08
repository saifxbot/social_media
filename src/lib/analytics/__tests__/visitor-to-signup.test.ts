jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

import { getVisitorToSignupMetric } from '../visitor-to-signup';

const now = new Date('2026-10-28T00:00:00.000Z');
const start = new Date('2026-08-01T00:00:00.000Z');
const row = {
  visitors: '100',
  converted_visitors: '12',
  email_visitors: '8',
  google_visitors: '5',
  unlinked_google_signups: '3',
};
const deps = () => ({
  readStart: jest.fn(async (): Promise<Date | null> => start),
  readCounts: jest.fn(async () => [row]),
});

describe('Visitor-to-Signup Conversion', () => {
  it('uses a mature 30-day visitor cohort and deduplicates source attribution', async () => {
    const readers = deps();
    const result = await getVisitorToSignupMetric(now, readers);
    expect(readers.readCounts).toHaveBeenCalledWith(
      new Date('2026-09-21T00:00:00.000Z'),
      new Date('2026-10-21T00:00:00.000Z'),
      now,
    );
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      visitors: 100,
      convertedVisitors: 12,
      emailConvertedVisitors: 8,
      googleConvertedVisitors: 5,
      googleSignupsWithoutBrowserLink: 3,
      conversionRate: 0.12,
      partialCoverage: false,
    });
  });

  it('waits until the first visitor cohort has a complete signup window', async () => {
    const unarmed = deps();
    unarmed.readStart.mockResolvedValueOnce(null);
    expect((await getVisitorToSignupMetric(now, unarmed)).status).toBe('not_armed');
    const collecting = deps();
    collecting.readStart.mockResolvedValueOnce(new Date('2026-10-22T00:00:00.000Z'));
    expect((await getVisitorToSignupMetric(now, collecting)).status).toBe('collecting');
    expect(collecting.readCounts).not.toHaveBeenCalled();
  });

  it('flags partial 30-day coverage', async () => {
    const readers = deps();
    readers.readStart.mockResolvedValueOnce(new Date('2026-10-01T00:00:00.000Z'));
    const result = await getVisitorToSignupMetric(now, readers);
    expect(result.partialCoverage).toBe(true);
    expect(result.window.start).toBe('2026-10-01T00:00:00.000Z');
  });

  it('keeps an empty cohort available without inventing a zero rate', async () => {
    const readers = deps();
    readers.readCounts.mockResolvedValueOnce([
      {
        visitors: '0',
        converted_visitors: '0',
        email_visitors: '0',
        google_visitors: '0',
        unlinked_google_signups: '0',
      },
    ]);
    expect(await getVisitorToSignupMetric(now, readers)).toMatchObject({
      available: true,
      visitors: 0,
      convertedVisitors: 0,
      conversionRate: null,
    });
  });

  it('rejects malformed counts and unavailable ClickHouse results', async () => {
    const invalid = deps();
    invalid.readCounts.mockResolvedValueOnce([{ ...row, converted_visitors: '101' }]);
    expect((await getVisitorToSignupMetric(now, invalid)).status).toBe('unavailable');
    const missing = deps();
    missing.readCounts.mockResolvedValueOnce([]);
    expect((await getVisitorToSignupMetric(now, missing)).status).toBe('unavailable');
    const failed = deps();
    failed.readCounts.mockRejectedValueOnce(new Error('ClickHouse down'));
    expect((await getVisitorToSignupMetric(now, failed)).status).toBe('unavailable');
  });
});
