/**
 * Checklist item 1 (in-session sanctions): a user whose login token still says
 * ACTIVE, but who an admin has since banned/suspended in the database, must be
 * rejected with a 403 before anything is written.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn() },
    post: { create: jest.fn(), findUnique: jest.fn() },
    comment: { create: jest.fn() },
    liveStream: { create: jest.fn() },
    message: { create: jest.fn() },
    conversation: { findUnique: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn() }));
jest.mock('@/lib/auth/resolvePagesApiUserId', () => ({ resolvePagesApiUserId: jest.fn() }));
jest.mock('@/lib/redis/redisCache', () => ({ redisCache: { get: jest.fn(), set: jest.fn(), del: jest.fn() } }));
jest.mock('@/lib/contentModeration', () => ({ moderateContent: jest.fn(), getModerationErrorMessage: jest.fn() }));
jest.mock('@/lib/queue/postQueue', () => ({ queuePostForIndexing: jest.fn() }));
jest.mock('@/lib/storage/savePostFiles', () => ({ savePostFiles: jest.fn() }));
jest.mock('@/lib/storage/deleteObject', () => ({ deleteObject: jest.fn() }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn() }));
jest.mock('@/lib/socket-io', () => ({ getIO: jest.fn() }));
jest.mock('@/lib/analytics/server-event', () => ({ trackBusinessPageMessageIfApplicable: jest.fn() }));
jest.mock('@/lib/analytics/recordLifecycleEvent', () => ({ recordLifecycleEventOnce: jest.fn() }));
jest.mock('@/lib/convertMentionUsernamesToIds', () => ({ convertMentionUsernamesToIds: jest.fn() }));
jest.mock('@/lib/mentionsActivityLogger', () => ({ mentionsActivityLogger: jest.fn() }));
jest.mock('@/lib/notification-preferences', () => ({ shouldCreateContentNotification: jest.fn() }));
jest.mock('@/lib/genderRestriction', () => ({ validateGenderInteraction: jest.fn() }));
jest.mock('@/lib/user-blocks', () => ({ areUsersBlocked: jest.fn() }));
jest.mock('@/lib/moderation/sacredSafeguard', () => ({ checkSacredTextSafeguard: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { getUserId } from '@/lib/auth/getUserId';
import { resolvePagesApiUserId } from '@/lib/auth/resolvePagesApiUserId';
import { POST as createPost } from '@/app/api/posts/POST';
import { POST as createComment } from '@/app/api/posts/[postId]/comments/POST';
import { POST as startLive } from '@/app/api/live/start/route';
import messagesHandler from '@/pages/api/messages';

const db = prisma as any;
const userFindUnique = db.user.findUnique as jest.Mock;

// The session/JWT still carries the login-time status: ACTIVE.
const sessionUser = { id: 'user-1', moderationStatus: 'ACTIVE' };

function setDbStatus(moderationStatus: string, suspendedUntil: Date | null = null) {
  userFindUnique.mockResolvedValue({ moderationStatus, suspendedUntil });
}

function mockPagesRes() {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  (getServerUser as jest.Mock).mockResolvedValue([sessionUser]);
  (getUserId as jest.Mock).mockResolvedValue(sessionUser.id);
  (resolvePagesApiUserId as jest.Mock).mockResolvedValue(sessionUser.id);
});

describe.each([
  ['BANNED', null, 'ACCOUNT_BANNED'],
  ['SUSPENDED', new Date(Date.now() + 24 * 60 * 60 * 1000), 'ACCOUNT_SUSPENDED'],
])('a user %s in the DB mid-session', (status, until, code) => {
  beforeEach(() => setDbStatus(status, until));

  it('cannot create a post', async () => {
    const form = new FormData();
    form.append('content', 'hello');
    const res = await createPost(new Request('http://test/api/posts', { method: 'POST', body: form }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe(code);
    expect(db.post.create).not.toHaveBeenCalled();
  });

  it('cannot comment on a post', async () => {
    const req = new Request('http://test/api/posts/1/comments', {
      method: 'POST',
      body: JSON.stringify({ content: 'hi' }),
    });
    const res = await createComment(req, { params: Promise.resolve({ postId: '1' }) });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe(code);
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it('cannot go live', async () => {
    const req = new Request('http://test/api/live/start', {
      method: 'POST',
      body: JSON.stringify({ title: 'live' }),
    });
    const res = await startLive(req as any);
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe(code);
    expect(db.liveStream.create).not.toHaveBeenCalled();
  });

  it('cannot send a direct message', async () => {
    const res = mockPagesRes();
    await messagesHandler({ method: 'POST', body: { conversationId: 'c1', content: 'hi' } } as any, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json.mock.calls[0][0].code).toBe(code);
    expect(db.conversation.findUnique).not.toHaveBeenCalled();
    expect(db.message.create).not.toHaveBeenCalled();
  });
});

describe('a user in good standing', () => {
  it('passes the sanction check (request continues to normal validation)', async () => {
    setDbStatus('ACTIVE');
    const req = new Request('http://test/api/live/start', { method: 'POST', body: JSON.stringify({}) });
    const res = await startLive(req as any);
    // Gets past the sanction check and fails on the missing title instead.
    expect(res.status).toBe(400);
  });

  it('is not blocked once a suspension has expired', async () => {
    setDbStatus('SUSPENDED', new Date(Date.now() - 1000));
    const req = new Request('http://test/api/live/start', { method: 'POST', body: JSON.stringify({}) });
    const res = await startLive(req as any);
    expect(res.status).toBe(400);
  });
});
