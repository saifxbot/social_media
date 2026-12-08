jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { user: { findUnique: jest.fn() }, video: { findMany: jest.fn() } },
}));

import prisma from '@/lib/prisma/prisma';
import {
  ageFromBirthDate,
  isViewerAdult,
  loadVideoPoliciesByFile,
  resolveVideoPolicy,
} from '@/lib/moderation/videoPolicy';

const findUnique = (prisma as any).user.findUnique as jest.Mock;
const findManyVideos = (prisma as any).video.findMany as jest.Mock;

describe('ageFromBirthDate', () => {
  const now = new Date(2026, 9, 3); // Oct 3, 2026

  it('counts a birthday that is today', () => {
    expect(ageFromBirthDate(new Date(2008, 9, 3), now)).toBe(18);
  });

  it('does not count a birthday that is tomorrow', () => {
    expect(ageFromBirthDate(new Date(2008, 9, 4), now)).toBe(17);
  });

  it('does not count a birthday later in the year', () => {
    expect(ageFromBirthDate(new Date(2008, 11, 1), now)).toBe(17);
  });
});

describe('isViewerAdult', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is unknown for a logged-out viewer, without a DB lookup', async () => {
    expect(await isViewerAdult(undefined)).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('is unknown when the profile has no birth date', async () => {
    findUnique.mockResolvedValue({ birthDate: null });
    expect(await isViewerAdult('u')).toBeNull();
  });

  it('is true for an 18+ viewer and false for a minor', async () => {
    findUnique.mockResolvedValueOnce({ birthDate: new Date(1990, 0, 1) });
    expect(await isViewerAdult('u')).toBe(true);
    findUnique.mockResolvedValueOnce({ birthDate: new Date(new Date().getFullYear() - 10, 0, 1) });
    expect(await isViewerAdult('u')).toBe(false);
  });
});

describe('resolveVideoPolicy', () => {
  const restricted = { isAgeRestricted: true, isSensitive: false };

  it('never gates a video that is not age-restricted', () => {
    for (const adult of [true, false, null]) {
      expect(resolveVideoPolicy({ isAgeRestricted: false, isSensitive: false }, adult).ageGate).toBe('NONE');
    }
  });

  it('lets a known adult straight through', () => {
    expect(resolveVideoPolicy(restricted, true).ageGate).toBe('NONE');
  });

  it('asks a viewer of unknown age to confirm', () => {
    expect(resolveVideoPolicy(restricted, null).ageGate).toBe('CONFIRM');
  });

  it('blocks a known minor', () => {
    expect(resolveVideoPolicy(restricted, false).ageGate).toBe('BLOCKED');
  });

  it('passes the sensitive flag through unchanged', () => {
    expect(resolveVideoPolicy({ isAgeRestricted: false, isSensitive: true }, null)).toEqual({
      isAgeRestricted: false,
      isSensitive: true,
      ageGate: 'NONE',
    });
  });
});

describe('loadVideoPoliciesByFile', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does no queries for no files', async () => {
    expect((await loadVideoPoliciesByFile([], 'u')).size).toBe(0);
    expect(findManyVideos).not.toHaveBeenCalled();
  });

  it('maps each file to its policy, looking up the viewer once only if needed', async () => {
    findManyVideos.mockResolvedValue([
      { originalFile: 'a.mp4', isAgeRestricted: true, isSensitive: false },
      { originalFile: 'b.mp4', isAgeRestricted: false, isSensitive: true },
    ]);
    findUnique.mockResolvedValue({ birthDate: new Date(new Date().getFullYear() - 12, 0, 1) });
    const policies = await loadVideoPoliciesByFile(['a.mp4', 'b.mp4'], 'u');
    expect(policies.get('a.mp4')?.ageGate).toBe('BLOCKED');
    expect(policies.get('b.mp4')).toEqual({ isAgeRestricted: false, isSensitive: true, ageGate: 'NONE' });
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('skips the viewer lookup when nothing is age-restricted', async () => {
    findManyVideos.mockResolvedValue([{ originalFile: 'b.mp4', isAgeRestricted: false, isSensitive: true }]);
    await loadVideoPoliciesByFile(['b.mp4'], 'u');
    expect(findUnique).not.toHaveBeenCalled();
  });
});
