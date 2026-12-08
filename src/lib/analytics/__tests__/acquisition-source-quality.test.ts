jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

import { getAcquisitionSourceQuality } from '../acquisition-source-quality';

const now = new Date('2026-10-28T00:00:00.000Z');
const started = new Date('2026-08-01T00:00:00.000Z');
const ms = (value: string) => new Date(value).getTime();
const visitors = [
  { aid: 'a1', first_ms: ms('2026-09-20T00:00:00Z'), source: 'newsletter', campaign: 'autumn' },
  { aid: 'a2', first_ms: ms('2026-09-21T00:00:00Z'), source: 'direct', campaign: '' },
  { aid: 'a3', first_ms: ms('2026-09-22T00:00:00Z'), source: 'social', campaign: '' },
];
const signups = [
  { uid: 'u1', aid: 'a1', signed_ms: ms('2026-09-22T01:00:00Z'), method: 'email' },
  { uid: 'u2', aid: '', signed_ms: ms('2026-09-25T01:00:00Z'), method: 'google' },
  { uid: 'u3', aid: 'a3', signed_ms: ms('2026-10-01T01:00:00Z'), method: 'email' },
];
const deps = () => ({
  readStart: jest.fn(async (): Promise<Date | null> => started),
  readVisitors: jest.fn(async () => visitors),
  readSignups: jest.fn(async () => signups),
  readLinks: jest.fn(async () => [{ uid: 'u2', aid: 'a2', linked_ms: ms('2026-09-25T02:00:00Z') }]),
  readUsers: jest.fn(async () => [
    { id: 'u1', createdAt: new Date('2026-09-22T00:30:00Z') },
    { id: 'u2', createdAt: new Date('2026-09-25T00:30:00Z') },
    { id: 'u3', createdAt: new Date('2026-10-01T00:30:00Z') },
  ]),
  readActivations: jest.fn(async () => [
    { userId: 'u1', activatedAt: new Date('2026-09-23T00:00:00Z') },
    { userId: 'u2', activatedAt: new Date('2026-10-03T00:00:00Z') },
  ]),
  readD7Returns: jest.fn(async () => [{ uid: 'u1' }]),
});

describe('Acquisition Source Quality', () => {
  it('uses a mature first-touch cohort and reports signup, activation and D7 return by source', async () => {
    const readers = deps();
    const result = await getAcquisitionSourceQuality(now, readers);
    expect(readers.readVisitors).toHaveBeenCalledWith(
      new Date('2026-09-13T00:00:00.000Z'),
      new Date('2026-10-13T00:00:00.000Z'),
    );
    expect(readers.readLinks).toHaveBeenCalledWith(['u2'], new Date('2026-09-13T00:00:00.000Z'), now);
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      totalVisitors: 3,
      totalSignups: 2,
      totalActivated: 1,
      totalD7Returned: 1,
      partialCoverage: false,
    });
    expect(result.sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'newsletter', visitors: 1, signups: 1, activated: 1, d7Returned: 1 }),
        expect.objectContaining({ source: 'direct', visitors: 1, signups: 1, activated: 0, d7Returned: 0 }),
        expect.objectContaining({ source: 'social', visitors: 1, signups: 0, signupRate: 0 }),
      ]),
    );
  });

  it('deduplicates a user linked to multiple visitor IDs and rejects older accounts', async () => {
    const readers = deps();
    readers.readLinks.mockResolvedValueOnce([
      { uid: 'u2', aid: 'a2', linked_ms: ms('2026-09-25T02:00:00Z') },
      { uid: 'u2', aid: 'a3', linked_ms: ms('2026-09-25T02:01:00Z') },
    ]);
    const result = await getAcquisitionSourceQuality(now, readers);
    expect(result.totalSignups).toBe(2);
  });

  it('distinguishes not armed, collecting and valid empty cohorts', async () => {
    const unarmed = deps();
    unarmed.readStart.mockResolvedValueOnce(null);
    expect((await getAcquisitionSourceQuality(now, unarmed)).status).toBe('not_armed');
    const collecting = deps();
    collecting.readStart.mockResolvedValueOnce(new Date('2026-10-14T00:00:00Z'));
    expect((await getAcquisitionSourceQuality(now, collecting)).status).toBe('collecting');
    expect(collecting.readVisitors).not.toHaveBeenCalled();
    const empty = deps();
    empty.readVisitors.mockResolvedValueOnce([]);
    expect(await getAcquisitionSourceQuality(now, empty)).toMatchObject({
      available: true,
      status: 'ready',
      totalVisitors: 0,
      totalSignups: 0,
      sources: [],
    });
  });

  it('marks partial coverage and bad data unavailable', async () => {
    const partial = deps();
    partial.readStart.mockResolvedValueOnce(new Date('2026-10-01T00:00:00Z'));
    partial.readVisitors.mockResolvedValueOnce([]);
    expect((await getAcquisitionSourceQuality(now, partial)).partialCoverage).toBe(true);
    const bad = deps();
    bad.readVisitors.mockResolvedValueOnce([{ ...visitors[0], first_ms: 'invalid' }]);
    expect((await getAcquisitionSourceQuality(now, bad)).status).toBe('unavailable');
    const failed = deps();
    failed.readVisitors.mockRejectedValueOnce(new Error('ClickHouse down'));
    expect((await getAcquisitionSourceQuality(now, failed)).status).toBe('unavailable');
  });
});
