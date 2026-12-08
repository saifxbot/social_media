import prisma from '@/lib/prisma/prisma';

export const ADULT_AGE = 18;

/**
 * How an age-restricted video is gated for one viewer:
 * - NONE: not age-restricted, or the viewer's birth date shows they're 18+.
 * - CONFIRM: age-restricted and we don't know the viewer's age (logged out, or no
 *   birth date on the profile) — the player asks them to confirm they're 18+.
 * - BLOCKED: age-restricted and the viewer's birth date shows they're under 18 —
 *   the API withholds the playback URLs entirely.
 */
export type AgeGate = 'NONE' | 'CONFIRM' | 'BLOCKED';

/** Admin-set playback policy, as returned to clients alongside a video. */
export interface VideoPolicy {
  isAgeRestricted: boolean;
  isSensitive: boolean;
  ageGate: AgeGate;
}

export function ageFromBirthDate(birthDate: Date, now: Date = new Date()): number {
  let age = now.getFullYear() - birthDate.getFullYear();
  const hadBirthdayThisYear =
    now.getMonth() > birthDate.getMonth() ||
    (now.getMonth() === birthDate.getMonth() && now.getDate() >= birthDate.getDate());
  if (!hadBirthdayThisYear) age -= 1;
  return age;
}

/** True/false when the viewer's age is known, null when it isn't (logged out or no birth date). */
export async function isViewerAdult(viewerId: string | undefined): Promise<boolean | null> {
  if (!viewerId) return null;
  const viewer = await prisma.user.findUnique({ where: { id: viewerId }, select: { birthDate: true } });
  if (!viewer?.birthDate) return null;
  return ageFromBirthDate(viewer.birthDate) >= ADULT_AGE;
}

/** Add to a Prisma `video` select to get the fields resolveVideoPolicy needs. */
export const VIDEO_POLICY_SELECT = { isAgeRestricted: true, isSensitive: true } as const;

/**
 * Prisma `video` where-fragment for listings: a viewer known to be under 18 isn't
 * shown age-restricted videos at all (rather than a list of blocked tiles).
 */
export function videoAgeWhere(viewerIsAdult: boolean | null): { isAgeRestricted?: false } {
  return viewerIsAdult === false ? { isAgeRestricted: false } : {};
}

export function resolveVideoPolicy(
  video: { isAgeRestricted: boolean; isSensitive: boolean },
  viewerIsAdult: boolean | null,
): VideoPolicy {
  let ageGate: AgeGate = 'NONE';
  if (video.isAgeRestricted && viewerIsAdult !== true) {
    ageGate = viewerIsAdult === false ? 'BLOCKED' : 'CONFIRM';
  }
  return { isAgeRestricted: video.isAgeRestricted, isSensitive: video.isSensitive, ageGate };
}

/**
 * Batched policy lookup for post media that doesn't go through toGetPost: maps each
 * video file name to its Video row's policy for this viewer, in one query (plus one
 * for the viewer's age, only if one of the videos is age-restricted).
 */
export async function loadVideoPoliciesByFile(
  fileNames: string[],
  viewerId: string | undefined,
): Promise<Map<string, VideoPolicy>> {
  const policies = new Map<string, VideoPolicy>();
  if (fileNames.length === 0) return policies;

  const videos = await prisma.video.findMany({
    where: { originalFile: { in: fileNames } },
    select: { originalFile: true, isAgeRestricted: true, isSensitive: true },
  });
  const viewerIsAdult = videos.some((v) => v.isAgeRestricted) ? await isViewerAdult(viewerId) : null;
  for (const video of videos) policies.set(video.originalFile, resolveVideoPolicy(video, viewerIsAdult));
  return policies;
}
