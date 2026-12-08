/** Checklist item 3: the profile media gallery carries the video policy and hides blocked videos' URLs. */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { visualMedia: { findMany: jest.fn() } },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn(async () => [{ id: 'viewer' }]) }));
jest.mock('@/lib/user-blocks', () => ({ areUsersBlocked: jest.fn(async () => false) }));
jest.mock('@/lib/genderRestriction', () => ({ validateGenderInteraction: jest.fn(async () => ({ isAllowed: true })) }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn((f: string) => `https://cdn/${f}`) }));
jest.mock('@/lib/moderation/videoPolicy', () => ({ loadVideoPoliciesByFile: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { loadVideoPoliciesByFile } from '@/lib/moderation/videoPolicy';
import { GET } from '@/app/api/users/[userId]/photos/GET';

it('attaches policies to videos and blanks blocked URLs', async () => {
  (prisma as any).visualMedia.findMany.mockResolvedValue([
    { type: 'VIDEO', fileName: 'a.mp4' },
    { type: 'VIDEO', fileName: 'b.mp4' },
    { type: 'PHOTO', fileName: 'p.jpg' },
  ]);
  (loadVideoPoliciesByFile as jest.Mock).mockResolvedValue(
    new Map([
      ['a.mp4', { isAgeRestricted: true, isSensitive: false, ageGate: 'BLOCKED' }],
      ['b.mp4', { isAgeRestricted: false, isSensitive: true, ageGate: 'NONE' }],
    ]),
  );

  const res = await GET(new Request('http://test'), { params: Promise.resolve({ userId: 'owner' }) });
  const media = await res.json();

  expect(loadVideoPoliciesByFile).toHaveBeenCalledWith(['a.mp4', 'b.mp4'], 'viewer');
  expect(media).toEqual([
    { type: 'VIDEO', url: '', isAgeRestricted: true, isSensitive: false, ageGate: 'BLOCKED' },
    { type: 'VIDEO', url: 'https://cdn/b.mp4', isAgeRestricted: false, isSensitive: true, ageGate: 'NONE' },
    { type: 'PHOTO', url: 'https://cdn/p.jpg' },
  ]);
});
