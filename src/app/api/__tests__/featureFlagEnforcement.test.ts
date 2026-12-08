/**
 * Checklist item 4 (feature flag consumption): each admin-managed flag switches its
 * feature off in the API, and the admin endpoint lists/clears the flags.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn(async () => ({ moderationStatus: 'ACTIVE', suspendedUntil: null })) },
    featureFlag: { findMany: jest.fn(), findUnique: jest.fn(), upsert: jest.fn() },
    settingChangeLog: { create: jest.fn() },
    comment: { create: jest.fn() },
    liveStream: { create: jest.fn() },
    message: { create: jest.fn() },
    conversation: { findUnique: jest.fn(), create: jest.fn() },
    post: { create: jest.fn() },
    video: { findMany: jest.fn(), count: jest.fn() },
  },
}));
jest.mock('@/lib/redis/redisCache', () => ({
  redisCache: {
    mget: jest.fn(async (...k: string[]) => k.map(() => null)),
    set: jest.fn(),
    del: jest.fn(),
    get: jest.fn(),
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn(async () => [{ id: 'user-1' }]) }));
jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn(async () => 'user-1') }));
jest.mock('@/lib/auth/resolvePagesApiUserId', () => ({ resolvePagesApiUserId: jest.fn(async () => 'user-1') }));
jest.mock('@/lib/admin/middleware-auth', () => ({
  requireAdminPermission: jest.fn(async () => ({ auth: { admin: { id: 'admin-1' } }, errorResponse: null })),
}));
jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/contentModeration', () => ({ moderateContent: jest.fn(), getModerationErrorMessage: jest.fn() }));
jest.mock('@/lib/queue/postQueue', () => ({ queuePostForIndexing: jest.fn() }));
jest.mock('@/lib/storage/savePostFiles', () => ({ savePostFiles: jest.fn() }));
jest.mock('@/lib/storage/deleteObject', () => ({ deleteObject: jest.fn() }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn() }));
jest.mock('@/lib/socket-io', () => ({ getIO: jest.fn() }));
jest.mock('@/lib/analytics/server-event', () => ({ trackBusinessPageMessageIfApplicable: jest.fn() }));
jest.mock('@/lib/analytics/recordLifecycleEvent', () => ({ recordLifecycleEventOnce: jest.fn() }));
jest.mock('@/lib/convertMentionUsernamesToIds', () => ({
  convertMentionUsernamesToIds: jest.fn(async ({ str }: any) => ({ str, usersMentioned: [] })),
}));
jest.mock('@/lib/mentionsActivityLogger', () => ({ mentionsActivityLogger: jest.fn() }));
jest.mock('@/lib/notification-preferences', () => ({ shouldCreateContentNotification: jest.fn() }));
jest.mock('@/lib/genderRestriction', () => ({ validateGenderInteraction: jest.fn() }));
jest.mock('@/lib/user-blocks', () => ({ areUsersBlocked: jest.fn(), visibleUserWhere: jest.fn(() => ({})) }));
jest.mock('@/lib/moderation/sacredSafeguard', () => ({ checkSacredTextSafeguard: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { redisCache } from '@/lib/redis/redisCache';
import { POST as createComment } from '@/app/api/posts/[postId]/comments/POST';
import { POST as startLive } from '@/app/api/live/start/route';
import { POST as createPost } from '@/app/api/posts/POST';
import { GET as getShorts } from '@/app/api/shorts/recommendations/route';
import { GET as getVideos } from '@/app/api/videos/route';
import messagesHandler from '@/pages/api/messages';
import conversationsHandler from '@/pages/api/conversations';
import { GET as adminGetFlags, POST as adminSetFlag } from '@/app/api/admin/feature-flags/route';
import { GET as publicGetFlags } from '@/app/api/feature-flags/route';

const db = prisma as any;

function switchOff(key: string) {
  db.featureFlag.findMany.mockImplementation(async ({ where }: any) =>
    where.key.in.includes(key) ? [{ key, isEnabled: false }] : [],
  );
}

function pagesRes() {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  db.featureFlag.findMany.mockResolvedValue([]);
});

describe('flags switch features off in the API', () => {
  it('COMMENTS_ENABLED off: commenting is rejected', async () => {
    switchOff('COMMENTS_ENABLED');
    const res = await createComment(
      new Request('http://t', { method: 'POST', body: JSON.stringify({ content: 'hi' }) }),
      { params: Promise.resolve({ postId: '1' }) },
    );
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('FEATURE_DISABLED');
    expect(db.comment.create).not.toHaveBeenCalled();
  });

  it('LIVE_STREAMING_ENABLED off: going live is rejected', async () => {
    switchOff('LIVE_STREAMING_ENABLED');
    const res = await startLive(new Request('http://t', { method: 'POST', body: '{}' }) as any);
    expect(res.status).toBe(403);
    expect(db.liveStream.create).not.toHaveBeenCalled();
  });

  it('SHORT_VIDEOS_ENABLED off: posting a short is rejected, the Shorts lists are empty', async () => {
    switchOff('SHORT_VIDEOS_ENABLED');
    const form = new FormData();
    form.append('content', 'a short');
    form.append('postType', 'SHORT');
    const res = await createPost(new Request('http://t', { method: 'POST', body: form }));
    expect(res.status).toBe(403);
    expect(db.post.create).not.toHaveBeenCalled();

    expect(
      (await (await getShorts(new Request('http://t/api/shorts/recommendations') as any)).json()).recommendations,
    ).toEqual([]);
    expect((await (await getVideos(new Request('http://t/api/videos?type=SHORT') as any)).json()).videos).toEqual([]);
    expect(db.video.findMany).not.toHaveBeenCalled();
  });

  it('PRIVATE_MESSAGES_ENABLED off: sending and starting conversations are rejected', async () => {
    switchOff('PRIVATE_MESSAGES_ENABLED');
    const r1 = pagesRes();
    await messagesHandler({ method: 'POST', body: { conversationId: 'c', content: 'hi' } } as any, r1);
    expect(r1.status).toHaveBeenCalledWith(403);
    const r2 = pagesRes();
    await conversationsHandler({ method: 'POST', body: { participantId: 'other' } } as any, r2);
    expect(r2.status).toHaveBeenCalledWith(403);
    expect(db.message.create).not.toHaveBeenCalled();
    expect(db.conversation.create).not.toHaveBeenCalled();
  });

  it('a switched-on feature still works (comments reach validation)', async () => {
    const res = await createComment(new Request('http://t', { method: 'POST', body: '{}' }), {
      params: Promise.resolve({ postId: '1' }),
    });
    expect(res.status).not.toBe(403);
  });
});

describe('flag endpoints', () => {
  it('the public endpoint reports every flag', async () => {
    switchOff('LIVE_STREAMING_ENABLED');
    expect(await (await publicGetFlags()).json()).toEqual({
      COMMENTS_ENABLED: true,
      SHORT_VIDEOS_ENABLED: true,
      PRIVATE_MESSAGES_ENABLED: true,
      LIVE_STREAMING_ENABLED: false,
    });
  });

  it('the admin list includes flags that have no row yet', async () => {
    db.featureFlag.findMany.mockResolvedValue([{ id: 'x', key: 'COMMENTS_ENABLED', isEnabled: false }]);
    const { featureFlags } = await (await adminGetFlags(new Request('http://t') as any)).json();
    expect(featureFlags.map((f: any) => [f.key, f.isEnabled])).toEqual([
      ['COMMENTS_ENABLED', false],
      ['LIVE_STREAMING_ENABLED', true],
      ['PRIVATE_MESSAGES_ENABLED', true],
      ['SHORT_VIDEOS_ENABLED', true],
    ]);
  });

  it('an admin toggle clears the cache so it applies immediately', async () => {
    db.featureFlag.upsert.mockResolvedValue({ key: 'COMMENTS_ENABLED', isEnabled: false, rules: null });
    const req = new Request('http://t', {
      method: 'POST',
      body: JSON.stringify({ key: 'COMMENTS_ENABLED', isEnabled: false, reason: 'test' }),
    });
    expect((await adminSetFlag(req as any)).status).toBe(200);
    expect((redisCache as any).del).toHaveBeenCalledWith('feature-flag:COMMENTS_ENABLED');
  });
});
