jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { report: { findFirst: jest.fn(), create: jest.fn() } },
}));
jest.mock('@/lib/moderation/reportCases', () => ({ findOrCreateOpenCase: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { findOrCreateOpenCase } from '@/lib/moderation/reportCases';
import { BLOCK_REPORT_DESCRIPTION, fileBlockReport } from '@/lib/moderation/blockReport';

const mockPrisma = prisma as any;

describe('fileBlockReport', () => {
  beforeEach(() => jest.clearAllMocks());

  it('files a USER report and attaches it to an open case', async () => {
    mockPrisma.report.findFirst.mockResolvedValue(null);

    await fileBlockReport('blocker', 'blocked');

    expect(mockPrisma.report.create).toHaveBeenCalledWith({
      data: {
        targetType: 'USER',
        targetId: 'blocked',
        reason: 'OTHER',
        description: BLOCK_REPORT_DESCRIPTION,
        reporterId: 'blocker',
      },
    });
    expect(findOrCreateOpenCase).toHaveBeenCalledWith('USER', 'blocked');
  });

  it('does not report a user the blocker already reported', async () => {
    mockPrisma.report.findFirst.mockResolvedValue({ id: 1 });

    await fileBlockReport('blocker', 'blocked');

    expect(mockPrisma.report.create).not.toHaveBeenCalled();
  });

  it('never throws, so a failed report cannot undo the block', async () => {
    mockPrisma.report.findFirst.mockRejectedValue(new Error('db down'));
    jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(fileBlockReport('blocker', 'blocked')).resolves.toBeUndefined();
  });
});
