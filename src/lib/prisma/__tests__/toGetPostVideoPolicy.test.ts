/**
 * Checklist item 3 (video policy enforcement) for videos inside posts — Shorts and
 * feed videos. Every post response goes through toGetPost, so the admin-set policy
 * of each post video is attached there, and a viewer known to be under 18 gets no
 * URL for an age-restricted one.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    video: { findMany: jest.fn(), findFirst: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
jest.mock('@/lib/convertMentionUsernamesToIds', () => ({
  convertMentionUsernamesToIds: jest.fn(async ({ str }: { str: string }) => ({ str })),
}));
jest.mock('@/lib/storage/fileNameToUrl', () => ({
  fileNameToUrl: jest.fn((f: string | null) => (f ? `https://cdn/${f}` : null)),
}));

import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { toGetPost, toGetPosts } from '@/lib/prisma/toGetPost';

const db = prisma as any;

const post: any = {
  id: 31,
  content: 'short',
  description: null,
  postType: 'SHORT',
  visibility: 'PUBLIC',
  category: null,
  allowComment: true,
  allowShare: true,
  allowRepost: true,
  createdAt: new Date(),
  businessPageId: null,
  BusinessPage: null,
  user: { id: 'author', username: 'a', name: 'A', profilePhoto: null },
  visualMedia: [
    { type: 'VIDEO', fileName: 'v.mp4', isBlurred: false },
    { type: 'PHOTO', fileName: 'p.jpg', isBlurred: false },
  ],
  liveStream: null,
  postLikes: [],
  reposts: [],
  _count: { postLikes: 0, comments: 0, reposts: 0 },
  repostOfId: null,
  repostOf: null,
};

function mockVideo(flags: { isAgeRestricted?: boolean; isSensitive?: boolean }) {
  db.video.findMany.mockResolvedValue([
    {
      id: 5,
      originalFile: 'v.mp4',
      duration: 10,
      thumbnail: 't.jpg',
      isAgeRestricted: false,
      isSensitive: false,
      ...flags,
      stats: { views: 0 },
      watchLaters: [],
    },
  ]);
}

const media = async () => (await toGetPost(post)).visualMedia;

beforeEach(() => {
  jest.clearAllMocks();
  (getServerUser as jest.Mock).mockResolvedValue([{ id: 'viewer' }]);
});

describe('toGetPost video policy', () => {
  it('attaches the policy to post videos only, not photos', async () => {
    mockVideo({ isSensitive: true });
    const [video, photo] = await media();
    expect(video).toMatchObject({ isAgeRestricted: false, isSensitive: true, ageGate: 'NONE' });
    expect(video.url).toBe('https://cdn/v.mp4');
    expect(photo.ageGate).toBeUndefined();
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it('asks a viewer with no birth date to confirm an age-restricted video', async () => {
    mockVideo({ isAgeRestricted: true });
    db.user.findUnique.mockResolvedValue({ birthDate: null });
    const [video] = await media();
    expect(video.ageGate).toBe('CONFIRM');
    expect(video.url).toBe('https://cdn/v.mp4');
  });

  it('lets an adult viewer through', async () => {
    mockVideo({ isAgeRestricted: true });
    db.user.findUnique.mockResolvedValue({ birthDate: new Date(1990, 0, 1) });
    expect((await media())[0].ageGate).toBe('NONE');
  });

  it('withholds the URL of an age-restricted video from a minor', async () => {
    mockVideo({ isAgeRestricted: true });
    db.user.findUnique.mockResolvedValue({ birthDate: new Date(new Date().getFullYear() - 14, 0, 1) });
    const [video, photo] = await media();
    expect(video.ageGate).toBe('BLOCKED');
    expect(video.url).toBe('');
    expect(photo.url).toBe('https://cdn/p.jpg');
  });
});

describe('toGetPosts batching', () => {
  const withMedia = (id: number, fileName: string, extra: any = {}) => ({
    ...post,
    id,
    visualMedia: [{ type: 'VIDEO', fileName, isBlurred: false }],
    ...extra,
  });

  it('converts a page with one video query and the given viewer, without writing', async () => {
    mockVideo({});
    const original = withMedia(1, 'orig.mp4', { content: 'hi @u2' });
    const page = [
      withMedia(10, 'a.mp4'),
      withMedia(11, 'b.mp4', { repostOfId: 1, repostOf: original }),
      withMedia(12, 'v.mp4', { content: '@u1 look' }),
    ];
    db.user.findMany.mockResolvedValue([
      { id: 'u1', username: 'ali' },
      { id: 'u2', username: 'sara' },
    ]);

    const result = await toGetPosts(page, { viewerId: 'viewer' });

    expect(getServerUser).not.toHaveBeenCalled();
    expect(db.video.findMany).toHaveBeenCalledTimes(1);
    expect(db.video.findMany.mock.calls[0][0].where.originalFile.in.sort()).toEqual(
      ['a.mp4', 'b.mp4', 'orig.mp4', 'v.mp4'].sort(),
    );
    expect(db.user.findMany).toHaveBeenCalledTimes(1);
    expect(db.video.findFirst).not.toHaveBeenCalled();

    expect(result.map((p) => p.id)).toEqual([10, 11, 12]);
    expect(result[1].repostOf?.id).toBe(1);
    expect(result[1].repostOf?.content).toBe('hi @sara');
    expect(result[2].content).toBe('@ali look');
    // Only v.mp4 has a synced Video; the rest come back without a videoId.
    expect(result[2].visualMedia[0].videoId).toBe(5);
    expect(result[0].visualMedia[0].videoId).toBeUndefined();
  });

  it('reads the viewer from the session once when no viewerId is given', async () => {
    mockVideo({});
    await toGetPosts([withMedia(1, 'a.mp4'), withMedia(2, 'b.mp4')]);
    expect(getServerUser).toHaveBeenCalledTimes(1);
  });
});
