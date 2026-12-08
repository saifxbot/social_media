/**
 * Checklist item 3 for Shorts recommendations: a viewer known to be under 18 isn't
 * recommended age-restricted shorts, and every short carries its policy flags.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn() },
    video: { findMany: jest.fn() },
    watchHistory: { findMany: jest.fn(async () => []) },
    subscription: { findMany: jest.fn(async () => []) },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
// The route checks the SHORT_VIDEOS_ENABLED flag; no row means enabled.
jest.mock('@/lib/featureFlags', () => ({ isFeatureEnabled: jest.fn(async () => true) }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn((f: string) => `https://cdn/${f}`) }));
jest.mock('@/lib/user-blocks', () => ({ visibleUserWhere: jest.fn(() => ({})) }));

import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { GET } from '@/app/api/shorts/recommendations/route';

const db = prisma as any;

const short = {
  id: 1,
  title: 's',
  originalFile: 's.mp4',
  isAgeRestricted: true,
  isSensitive: true,
  transcodes: [],
  uploader: { id: 'a' },
  channel: null,
  stats: null,
  likes: [],
  _count: { likes: 0 },
};

const call = () => GET(new Request('http://test/api/shorts/recommendations?limit=1&categories=COMEDY') as any);

beforeEach(() => {
  jest.clearAllMocks();
  (getServerUser as jest.Mock).mockResolvedValue([{ id: 'viewer' }]);
  db.video.findMany.mockResolvedValue([short]);
});

describe('GET /api/shorts/recommendations video policy', () => {
  it('excludes age-restricted shorts for a minor', async () => {
    db.user.findUnique.mockResolvedValue({ birthDate: new Date(new Date().getFullYear() - 13, 0, 1) });
    await call();
    expect(db.video.findMany.mock.calls[0][0].where.isAgeRestricted).toBe(false);
  });

  it('includes them for a viewer of unknown age, flagged to confirm and blur', async () => {
    db.user.findUnique.mockResolvedValue({ birthDate: null });
    const data = await (await call()).json();
    expect(db.video.findMany.mock.calls[0][0].where).not.toHaveProperty('isAgeRestricted');
    expect(data.recommendations[0].videos[0]).toMatchObject({
      isAgeRestricted: true,
      isSensitive: true,
      ageGate: 'CONFIRM',
    });
  });

  it('includes them for an adult with no age gate', async () => {
    db.user.findUnique.mockResolvedValue({ birthDate: new Date(1990, 0, 1) });
    const data = await (await call()).json();
    expect(data.recommendations[0].videos[0].ageGate).toBe('NONE');
  });
});
