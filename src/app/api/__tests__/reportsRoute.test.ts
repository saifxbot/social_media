/**
 * Checklist item 5: POST /api/reports validates against the ReportTargetType /
 * ReportReason enums, and groups each report into its target's open ModerationCase
 * so it shows up in the admin report queue.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    report: { findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    moderationCase: { findFirst: jest.fn(), create: jest.fn() },
    user: { count: jest.fn() },
    post: { count: jest.fn() },
    comment: { count: jest.fn() },
    video: { count: jest.fn() },
    videoComment: { count: jest.fn() },
    channel: { count: jest.fn() },
    marketplaceListing: { count: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
// Pass the handler straight through; rate limiting has its own tests.
jest.mock('@/lib/rate-limit/withRateLimit', () => ({ withRateLimit: (handler: any) => handler }));

import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { POST } from '@/app/api/reports/route';
import { POST as legacyPOST } from '@/app/api/report/route';

const db = prisma as any;

function post(body: unknown) {
  return POST(
    new Request('http://t/api/reports', { method: 'POST', body: JSON.stringify(body) }) as any,
    undefined as any,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (getServerUser as jest.Mock).mockResolvedValue([{ id: 'me' }]);
  for (const model of ['user', 'post', 'comment', 'video', 'videoComment', 'channel', 'marketplaceListing']) {
    db[model].count.mockResolvedValue(1);
  }
  db.report.findFirst.mockResolvedValue(null);
  db.report.create.mockImplementation(async ({ data }: any) => ({ id: 1, ...data }));
  db.moderationCase.findFirst.mockResolvedValue(null);
  db.moderationCase.create.mockResolvedValue({ id: 77 });
});

describe('POST /api/reports', () => {
  it('requires a logged-in user', async () => {
    (getServerUser as jest.Mock).mockResolvedValue([undefined]);
    expect((await post({ targetType: 'COMMENT', targetId: 5, reason: 'SPAM' })).status).toBe(401);
  });

  it('rejects values outside the ReportTargetType / ReportReason enums', async () => {
    expect((await post({ targetType: 'BANANA', targetId: 5, reason: 'SPAM' })).status).toBe(400);
    expect((await post({ targetType: 'COMMENT', targetId: 5, reason: 'BORED' })).status).toBe(400);
    expect((await post({ targetType: 'COMMENT', reason: 'SPAM' })).status).toBe(400);
    expect(db.report.create).not.toHaveBeenCalled();
  });

  it('does not let a user report themselves', async () => {
    expect((await post({ targetType: 'USER', targetId: 'me', reason: 'HARASSMENT' })).status).toBe(400);
  });

  it('404s when the reported item does not exist', async () => {
    db.comment.count.mockResolvedValue(0);
    expect((await post({ targetType: 'COMMENT', targetId: 5, reason: 'SPAM' })).status).toBe(404);
    expect((await post({ targetType: 'POST', targetId: 'abc', reason: 'SPAM' })).status).toBe(404);
  });

  it('409s on a duplicate report from the same user', async () => {
    db.report.findFirst.mockResolvedValue({ id: 3 });
    expect((await post({ targetType: 'COMMENT', targetId: 5, reason: 'SPAM' })).status).toBe(409);
  });

  it('stores a comment report with a string targetId and links it to a new case', async () => {
    const res = await post({ targetType: 'COMMENT', targetId: 5, reason: 'HATE', description: '  rude  ' });
    expect(res.status).toBe(201);
    expect(db.report.create).toHaveBeenCalledWith({
      data: { targetType: 'COMMENT', targetId: '5', reason: 'HATE', description: 'rude', reporterId: 'me' },
    });
    expect(db.moderationCase.create).toHaveBeenCalledWith({
      data: { targetType: 'COMMENT', targetId: '5', status: 'NEW', priorityScore: 10 },
    });
    expect(db.report.updateMany).toHaveBeenCalledWith({
      where: { targetType: 'COMMENT', targetId: '5', caseId: null, status: { in: ['PENDING', 'UNDER_REVIEW'] } },
      data: { caseId: 77 },
    });
    expect((await res.json()).report.caseId).toBe(77);
  });

  it('reuses the open case for a target that was already reported', async () => {
    db.moderationCase.findFirst.mockResolvedValue({ id: 12 });
    await post({ targetType: 'USER', targetId: 'someone', reason: 'HARASSMENT' });
    expect(db.moderationCase.create).not.toHaveBeenCalled();
    expect(db.report.updateMany.mock.calls[0][0].data).toEqual({ caseId: 12 });
  });

  it('keeps the report even if grouping into a case fails', async () => {
    db.moderationCase.findFirst.mockRejectedValue(new Error('db'));
    const res = await post({ targetType: 'VIDEO', targetId: 9, reason: 'COPYRIGHT' });
    expect(res.status).toBe(201);
    expect(db.report.create).toHaveBeenCalled();
  });

  it('/api/report is an alias of the same handler', () => {
    expect(legacyPOST).toBe(POST);
  });
});
