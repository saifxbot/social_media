/**
 * Checklist item 3 for video listings (cards/thumbnails): each list carries the
 * policy flags, and a viewer known to be under 18 isn't shown age-restricted videos.
 * Also covers the moderation filters these lists were missing (checklist item 2).
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn() },
    video: { findMany: jest.fn(), findUnique: jest.fn() },
    visualMedia: { findMany: jest.fn(async () => []) },
    post: { findMany: jest.fn(async () => []) },
    watchHistory: { findMany: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn(async () => [{ id: 'viewer' }]) }));
jest.mock('@/lib/user-blocks', () => ({
  areUsersBlocked: jest.fn(async () => false),
  visibleUserWhere: jest.fn(() => ({})),
}));
jest.mock('@/lib/genderRestriction', () => ({ validateGenderInteraction: jest.fn(async () => ({ isAllowed: true })) }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({
  fileNameToUrl: jest.fn((f: string) => (f ? `https://cdn/${f}` : null)),
}));

import prisma from '@/lib/prisma/prisma';
import { GET as getUserVideos } from '@/app/api/users/[userId]/videos/route';
import { GET as getRelated } from '@/app/api/videos/[id]/related/route';
import { GET as getHistory } from '@/app/api/videos/history/route';

const db = prisma as any;
const MINOR = { birthDate: new Date(new Date().getFullYear() - 13, 0, 1) };
const UNKNOWN = { birthDate: null };

const video = {
  id: 2,
  title: 'v',
  description: null,
  thumbnail: 't.jpg',
  duration: 10,
  createdAt: new Date(),
  originalFile: 'v.mp4',
  category: 'EDUCATION',
  channelId: null,
  isAgeRestricted: true,
  isSensitive: true,
  transcodes: [],
  uploader: { id: 'a', name: 'A', username: 'a', profilePhoto: null },
  channel: null,
  stats: { views: 1, comments: 0 },
  videoScore: null,
  likes: [],
  _count: { likes: 0, comments: 0 },
};

beforeEach(() => jest.clearAllMocks());

describe('GET /api/users/[userId]/videos', () => {
  const call = () => getUserVideos(new Request('http://test'), { params: Promise.resolve({ userId: 'a' }) });

  it('hides age-restricted videos from a minor', async () => {
    db.user.findUnique.mockResolvedValue(MINOR);
    db.video.findMany.mockResolvedValue([]);
    await call();
    expect(db.video.findMany.mock.calls[0][0].where.isAgeRestricted).toBe(false);
  });

  it('returns the policy on each video otherwise', async () => {
    db.user.findUnique.mockResolvedValue(UNKNOWN);
    db.video.findMany.mockResolvedValue([video]);
    const {
      videos: [v],
    } = await (await call()).json();
    expect(db.video.findMany.mock.calls[0][0].where).not.toHaveProperty('isAgeRestricted');
    expect(v).toMatchObject({ isAgeRestricted: true, isSensitive: true, ageGate: 'CONFIRM' });
  });
});

describe('GET /api/videos/[id]/related', () => {
  const call = () => getRelated(new Request('http://test') as any, { params: Promise.resolve({ id: '1' }) });

  beforeEach(() => {
    db.video.findUnique.mockResolvedValue({ id: 1, category: 'EDUCATION', channelId: 3, uploaderId: 'a' });
    db.video.findMany.mockImplementation(async ({ where }: any) => (where.id?.in ? [video] : [{ id: 2 }]));
    db.watchHistory.findMany.mockResolvedValue([]);
  });

  it('re-applies moderation to every candidate and hides age-restricted videos from a minor', async () => {
    db.user.findUnique.mockResolvedValue(MINOR);
    await call();
    const final = db.video.findMany.mock.calls.find(([a]: any) => a.where.id?.in)[0].where;
    expect(final).toMatchObject({
      status: 'READY',
      visibility: 'PUBLIC',
      moderationStatus: 'ACTIVE',
      isAgeRestricted: false,
      channel: { moderationStatus: 'ACTIVE' },
    });
  });

  it('returns the policy on each up-next video', async () => {
    db.user.findUnique.mockResolvedValue(UNKNOWN);
    const { videos } = await (await call()).json();
    expect(videos[0]).toMatchObject({ isAgeRestricted: true, isSensitive: true, ageGate: 'CONFIRM' });
  });
});

describe('GET /api/videos/history', () => {
  it('drops moderated videos, hides age-restricted ones from a minor, and returns the policy', async () => {
    db.user.findUnique.mockResolvedValue(MINOR);
    db.watchHistory.findMany.mockResolvedValue([
      { lastWatchedAt: new Date(), progress: 0, completed: false, video: { ...video, isAgeRestricted: false } },
    ]);
    const res = await getHistory();
    const where = db.watchHistory.findMany.mock.calls[0][0].where.video;
    expect(where).toMatchObject({ moderationStatus: 'ACTIVE', isAgeRestricted: false });
    const body = await res.json();
    expect(body.videos[0]).toMatchObject({ isSensitive: true, ageGate: 'NONE' });
  });
});
