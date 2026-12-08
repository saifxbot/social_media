/**
 * Checklist item 2 (single-item GET moderation guard): /api/posts/[id],
 * /api/videos/[id], and /api/channels/[handle] must 404 unless ACTIVE (public),
 * so a moderated item can't be opened through a direct link.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    post: { findUnique: jest.fn(), findFirst: jest.fn() },
    video: { findUnique: jest.fn() },
    visualMedia: { findFirst: jest.fn() },
    postLike: { findUnique: jest.fn() },
    channel: { findFirst: jest.fn() },
    user: { findUnique: jest.fn() },
    subscription: { findUnique: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn() }));
jest.mock('@/lib/redis/redisCache', () => ({ redisCache: { get: jest.fn(), set: jest.fn() } }));
jest.mock('@/lib/user-blocks', () => ({
  areUsersBlocked: jest.fn(),
  visibleUserWhere: jest.fn(() => ({})),
}));
// Real moderation checks (isPostPubliclyVisible / ACTIVE_POST_WHERE); only the
// friendship lookups are stubbed.
jest.mock('@/lib/postVisibility', () => ({
  ...jest.requireActual('@/lib/postVisibility'),
  canViewPost: jest.fn(),
  getMutualFollowIds: jest.fn(),
}));
jest.mock('@/lib/prisma/toGetPost', () => ({
  toGetPost: jest.fn(async (p: any) => ({ id: p.id })),
  toGetPosts: jest.fn(async (ps: any[]) => ps.map((p) => ({ id: p.id }))),
}));
jest.mock('@/lib/prisma/ensureBusinessPageOnPost', () => ({ ensureBusinessPageOnPost: jest.fn(async (p: any) => p) }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn((f: string) => f) }));
jest.mock('@/lib/bunny', () => ({ bunnyDeleteVideo: jest.fn() }));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { getUserId } from '@/lib/auth/getUserId';
import { redisCache } from '@/lib/redis/redisCache';
import { areUsersBlocked } from '@/lib/user-blocks';
import { GET as getPost } from '@/app/api/posts/[postId]/GET';
import { GET as getVideo } from '@/app/api/videos/[id]/route';
import { GET as getChannelByHandle } from '@/app/api/channels/[handle]/route';

const db = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
  (getServerUser as jest.Mock).mockResolvedValue([{ id: 'viewer' }]);
  (getUserId as jest.Mock).mockResolvedValue(null);
  (areUsersBlocked as jest.Mock).mockResolvedValue(false);
  (redisCache.get as jest.Mock).mockResolvedValue(null);
});

describe('GET /api/posts/[postId]', () => {
  const fullPost = { id: 7, visibility: 'PUBLIC', user: { id: 'author' }, repostOfId: null };

  /** The route makes two kinds of post lookups: the full post, and the moderation-state check. */
  function mockPost(state: { moderationStatus: string; repostOf?: { moderationStatus: string } | null } | null) {
    db.post.findUnique.mockImplementation(async ({ select }: any) => {
      const isStateCheck = select.repostOf?.select?.moderationStatus;
      if (isStateCheck) return state && { repostOf: null, ...state };
      return state ? fullPost : null;
    });
  }

  const call = () => getPost(new Request('http://test/api/posts/7'), { params: Promise.resolve({ postId: '7' }) });

  it('serves an ACTIVE post', async () => {
    mockPost({ moderationStatus: 'ACTIVE' });
    expect((await call()).status).toBe(200);
  });

  it.each(['HIDDEN', 'REMOVED_BY_ADMIN', 'SUSPENDED'])('404s a %s post', async (status) => {
    mockPost({ moderationStatus: status });
    expect((await call()).status).toBe(404);
  });

  it('does not cache a moderated post', async () => {
    mockPost({ moderationStatus: 'HIDDEN' });
    await call();
    expect(redisCache.set).not.toHaveBeenCalled();
  });

  it('404s a post moderated after it was cached (stale Redis entry)', async () => {
    (redisCache.get as jest.Mock).mockResolvedValue(JSON.stringify(fullPost));
    mockPost({ moderationStatus: 'REMOVED_BY_ADMIN' });
    expect((await call()).status).toBe(404);
  });

  it('still serves an ACTIVE post from cache', async () => {
    (redisCache.get as jest.Mock).mockResolvedValue(JSON.stringify(fullPost));
    mockPost({ moderationStatus: 'ACTIVE' });
    expect((await call()).status).toBe(200);
  });

  it('404s a repost whose original was removed', async () => {
    mockPost({ moderationStatus: 'ACTIVE', repostOf: { moderationStatus: 'REMOVED_BY_ADMIN' } });
    expect((await call()).status).toBe(404);
  });
});

describe('GET /api/videos/[id]', () => {
  const activeVideo = {
    id: 5,
    title: 't',
    originalFile: 'v.mp4',
    transcodes: [],
    uploader: { id: 'author' },
    channel: {
      id: 1,
      moderationStatus: 'ACTIVE',
      name: 'c',
      handle: 'c',
      avatar: null,
      _count: { subscribers: 0 },
      subscribers: [],
    },
    stats: null,
    likes: [],
    watchLaters: [],
    _count: { likes: 0, comments: 0 },
  };

  const call = () => getVideo(new Request('http://test/api/videos/5') as any, { params: Promise.resolve({ id: '5' }) });

  beforeEach(() => {
    db.video.findUnique.mockResolvedValue(activeVideo);
    db.visualMedia.findFirst.mockResolvedValue(null);
  });

  it('serves an ACTIVE video and only queries ACTIVE videos', async () => {
    expect((await call()).status).toBe(200);
    expect(db.video.findUnique.mock.calls[0][0].where).toEqual({ id: 5, moderationStatus: 'ACTIVE' });
  });

  it('404s when the video is not ACTIVE (filtered out by the query)', async () => {
    db.video.findUnique.mockResolvedValue(null);
    expect((await call()).status).toBe(404);
  });

  it('404s a video on a moderated channel', async () => {
    db.video.findUnique.mockResolvedValue({
      ...activeVideo,
      channel: { ...activeVideo.channel, moderationStatus: 'SUSPENDED' },
    });
    expect((await call()).status).toBe(404);
  });

  it('404s a video whose parent post was removed', async () => {
    db.visualMedia.findFirst.mockResolvedValue({ postId: 9 });
    db.post.findUnique.mockResolvedValue({
      id: 9,
      moderationStatus: 'HIDDEN',
      _count: { comments: 0, postLikes: 0 },
      postLikes: [],
    });
    expect((await call()).status).toBe(404);
  });

  it('serves a video whose parent post is ACTIVE', async () => {
    db.visualMedia.findFirst.mockResolvedValue({ postId: 9 });
    db.post.findUnique.mockResolvedValue({
      id: 9,
      moderationStatus: 'ACTIVE',
      _count: { comments: 0, postLikes: 0 },
      postLikes: [],
    });
    expect((await call()).status).toBe(200);
  });
});

describe('GET /api/channels/[handle]', () => {
  const activeChannel = {
    id: 1,
    name: 'Gaming',
    handle: 'gaming',
    about: null,
    category: 'GAMING',
    avatar: null,
    banner: null,
    ownerId: 'owner-1',
    moderationStatus: 'ACTIVE',
    createdAt: new Date(),
    owner: { id: 'owner-1', name: 'Owner', username: 'owner', image: null },
    _count: { subscribers: 0, videos: 0 },
  };

  const call = () =>
    getChannelByHandle(new NextRequest('http://test/api/channels/gaming'), {
      params: Promise.resolve({ handle: 'gaming' }),
    });

  beforeEach(() => {
    db.channel.findFirst.mockResolvedValue(activeChannel);
    db.subscription.findUnique.mockResolvedValue(null);
  });

  it('serves an ACTIVE channel', async () => {
    expect((await call()).status).toBe(200);
  });

  it.each(['HIDDEN', 'REMOVED_BY_ADMIN', 'SUSPENDED'])(
    '404s a %s channel for the public',
    async (status) => {
      db.channel.findFirst.mockResolvedValue({ ...activeChannel, moderationStatus: status });
      expect((await call()).status).toBe(404);
    },
  );

  it('allows the owner to open a HIDDEN channel', async () => {
    (getUserId as jest.Mock).mockResolvedValue('owner-1');
    db.channel.findFirst.mockResolvedValue({ ...activeChannel, moderationStatus: 'HIDDEN' });
    expect((await call()).status).toBe(200);
  });
});
