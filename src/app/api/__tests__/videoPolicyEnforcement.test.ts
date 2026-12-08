/**
 * Checklist item 3 (video policy enforcement), server side: GET /api/videos/[id]
 * returns the admin-set policy, and withholds playback URLs from viewers known
 * to be under 18 when the video is age-restricted.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn() },
    video: { findUnique: jest.fn() },
    visualMedia: { findFirst: jest.fn() },
    post: { findUnique: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
jest.mock('@/lib/user-blocks', () => ({ areUsersBlocked: jest.fn(async () => false) }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn((f: string) => `https://cdn/${f}`) }));
jest.mock('@/lib/bunny', () => ({ bunnyDeleteVideo: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { GET as getVideo } from '@/app/api/videos/[id]/route';

const db = prisma as any;

function video(flags: { isAgeRestricted?: boolean; isSensitive?: boolean }) {
  return {
    id: 5,
    title: 't',
    originalFile: 'v.mp4',
    isAgeRestricted: false,
    isSensitive: false,
    ...flags,
    transcodes: [{ quality: 'P720', filePath: 'v_720p.mp4', status: 'READY' }],
    uploader: { id: 'author' },
    channel: null,
    stats: null,
    likes: [],
    watchLaters: [],
    _count: { likes: 0, comments: 0 },
  };
}

async function fetchVideo() {
  const res = await getVideo(new Request('http://test/api/videos/5') as any, { params: Promise.resolve({ id: '5' }) });
  expect(res.status).toBe(200);
  return (await res.json()).video;
}

beforeEach(() => {
  jest.clearAllMocks();
  db.visualMedia.findFirst.mockResolvedValue(null);
  (getServerUser as jest.Mock).mockResolvedValue([{ id: 'viewer' }]);
});

describe('GET /api/videos/[id] video policy', () => {
  it('a normal video plays with no gate', async () => {
    db.video.findUnique.mockResolvedValue(video({}));
    const v = await fetchVideo();
    expect(v).toMatchObject({ isAgeRestricted: false, isSensitive: false, ageGate: 'NONE' });
    expect(v.url).toBe('https://cdn/v_720p.mp4');
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it('a sensitive video is flagged for blur but still playable', async () => {
    db.video.findUnique.mockResolvedValue(video({ isSensitive: true }));
    const v = await fetchVideo();
    expect(v).toMatchObject({ isSensitive: true, ageGate: 'NONE' });
    expect(v.url).toBeTruthy();
  });

  it('age-restricted + adult viewer: no gate', async () => {
    db.video.findUnique.mockResolvedValue(video({ isAgeRestricted: true }));
    db.user.findUnique.mockResolvedValue({ birthDate: new Date(1990, 0, 1) });
    const v = await fetchVideo();
    expect(v.ageGate).toBe('NONE');
    expect(v.url).toBeTruthy();
  });

  it('age-restricted + no birth date: asks to confirm, still playable after confirming', async () => {
    db.video.findUnique.mockResolvedValue(video({ isAgeRestricted: true }));
    db.user.findUnique.mockResolvedValue({ birthDate: null });
    const v = await fetchVideo();
    expect(v.ageGate).toBe('CONFIRM');
    expect(v.url).toBeTruthy();
  });

  it('age-restricted + logged out: asks to confirm', async () => {
    (getServerUser as jest.Mock).mockResolvedValue([undefined]);
    db.video.findUnique.mockResolvedValue(video({ isAgeRestricted: true }));
    expect((await fetchVideo()).ageGate).toBe('CONFIRM');
  });

  it('age-restricted + minor: blocked, and no playback URLs are sent', async () => {
    db.video.findUnique.mockResolvedValue(video({ isAgeRestricted: true }));
    db.user.findUnique.mockResolvedValue({ birthDate: new Date(new Date().getFullYear() - 15, 0, 1) });
    const v = await fetchVideo();
    expect(v.ageGate).toBe('BLOCKED');
    expect(v.url).toBe('');
    expect(v.sources).toBeUndefined();
  });
});
