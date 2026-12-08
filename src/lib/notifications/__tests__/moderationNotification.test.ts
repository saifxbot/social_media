jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { upsert: jest.fn(async () => ({ id: 'platform' })) },
    activity: { create: jest.fn() },
  },
}));

import prisma from '@/lib/prisma/prisma';
import {
  moderationReasonLabel,
  notifyAccountSuspended,
  notifyAccountWarned,
  notifyContentRemoved,
} from '@/lib/notifications/moderationNotification';

const db = prisma as any;

beforeEach(() => jest.clearAllMocks());

describe('moderation notifications', () => {
  it('CONTENT_REMOVED: from the Amanah account, to the owner, naming the content and reason label', async () => {
    await notifyContentRemoved({ targetUserId: 'owner', kind: 'comment', contentId: 9, reason: 'SPAM_COMMERCIAL' });
    expect(db.activity.create).toHaveBeenCalledWith({
      data: {
        type: 'CONTENT_REMOVED',
        sourceId: 0,
        targetId: 9,
        sourceUserId: 'platform',
        targetUserId: 'owner',
        notificationMessage:
          'Your comment was removed for violating our community guidelines. Reason: Spam / Commercial Exploitation',
      },
    });
  });

  it('ACCOUNT_SUSPENDED includes the end date when there is one', async () => {
    await notifyAccountSuspended({
      targetUserId: 'u',
      suspendedUntil: new Date('2026-10-11T12:00:00Z'),
      reason: 'HARASSMENT',
    });
    expect(db.activity.create.mock.calls[0][0].data).toMatchObject({
      type: 'ACCOUNT_SUSPENDED',
      notificationMessage: 'Your account has been suspended until 2026-10-11. Reason: Harassment, Bullying, or Threats',
    });
  });

  it('WARNING without a reason', async () => {
    await notifyAccountWarned({ targetUserId: 'u' });
    expect(db.activity.create.mock.calls[0][0].data).toMatchObject({
      type: 'WARNING',
      notificationMessage: 'You received a warning from our moderation team.',
    });
  });

  it('never throws, so a failed notice cannot fail the moderation action', async () => {
    db.activity.create.mockRejectedValueOnce(new Error('db down'));
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(notifyAccountWarned({ targetUserId: 'u' })).resolves.toBeUndefined();
    spy.mockRestore();
  });

  it('turns reason codes into readable labels', () => {
    expect(moderationReasonLabel('HATE_SPEECH')).toBe('Hate Speech or Discrimination');
    expect(moderationReasonLabel('POLICY_VIOLATION')).toBe('Policy violation');
    expect(moderationReasonLabel('Posted the same link 40 times')).toBe('Posted the same link 40 times');
  });
});
