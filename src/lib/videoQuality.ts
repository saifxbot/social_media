/**
 * Video rendition ladder shared by the transcode pipeline, the API routes that
 * turn VideoTranscode rows into player sources, and the player itself.
 * Kept free of server-only imports so client components can use it.
 */
export const VIDEO_RENDITIONS = [
  { quality: 'P1080', label: '1080p', height: 1080 },
  { quality: 'P720', label: '720p', height: 720 },
  { quality: 'P480', label: '480p', height: 480 },
  { quality: 'P360', label: '360p', height: 360 },
] as const;

export type VideoRendition = (typeof VIDEO_RENDITIONS)[number];
export type VideoRenditionLabel = VideoRendition['label'];

/** Quality the player starts on when it's available: sharp enough without the 1080p data cost. */
export const DEFAULT_PLAYBACK_LABEL: VideoRenditionLabel = '720p';

/** `P720` → `720p`; unknown values pass through unchanged. */
export function videoQualityLabel(quality: string): string {
  return VIDEO_RENDITIONS.find((r) => r.quality === quality)?.label ?? quality;
}

/** Vertical resolution encoded in a label such as `1080p`, or 0 when there is none. */
export function labelHeight(label: string): number {
  const match = /^(\d+)p$/.exec(label);
  return match ? Number(match[1]) : 0;
}

const STANDARD_HEIGHTS = [2160, 1440, 1080, 720, 480, 360, 240, 144] as const;

/**
 * Label for a decoded video's actual resolution, e.g. 1280×720 → `720p`. Uses the shorter side so a
 * vertical 1080×1920 short reads `1080p`, and snaps to the nearest standard step (a 718px encode is
 * still "720p"). Returns null until dimensions are known.
 */
export function resolutionLabel(width: number, height: number): string | null {
  const shortSide = Math.min(width, height);
  if (!shortSide) return null;
  const nearest = STANDARD_HEIGHTS.reduce((best, h) =>
    Math.abs(h - shortSide) < Math.abs(best - shortSide) ? h : best,
  );
  return `${nearest}p`;
}

/** Highest quality first, the order quality menus list them in. */
export function sortSourcesByQuality<T extends { label: string }>(sources: T[]): T[] {
  return [...sources].sort((a, b) => labelHeight(b.label) - labelHeight(a.label));
}
