/**
 * Creates the `Video` row (plus `VideoStats` and transcodes) for each video attached to a post,
 * so the post shows up in /api/videos listings (Shorts row, Videos page).
 *
 * Call it right after a post with media is written. It is idempotent: files that already have a
 * `Video` are skipped (or linked to the post if they predate `Video.postId`).
 */
import prisma from '@/lib/prisma/prisma';
import { parseRenditionPath } from '@/lib/media/tiering';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { VIDEO_RENDITIONS } from '@/lib/videoQuality';
import { VideoCategory } from '@prisma/client';

export function mapToVideoCategory(cat: string | null): VideoCategory {
  if (!cat) return VideoCategory.ENTERTAINMENT;
  const upper = cat.toUpperCase();

  const mapping: Record<string, VideoCategory> = {
    LEARN: VideoCategory.EDUCATION,
    HEALTH: VideoCategory.FITNESS,
    FINANCE: VideoCategory.BUSINESS,
    SHOP: VideoCategory.OTHER,
    SOCIAL: VideoCategory.OTHER,
  };

  if (mapping[upper]) {
    return mapping[upper];
  }

  const validCategories = Object.values(VideoCategory) as string[];
  if (validCategories.includes(upper)) {
    return upper as VideoCategory;
  }
  return VideoCategory.ENTERTAINMENT;
}

/**
 * `videos/<base>_720p.mp4` (Bunny) or `media/<base>_720p.mp4` (tiered) → its folder and base;
 * null for files that don't follow the transcode naming.
 */
function transcodeBase(fileName: string): { folder: string; base: string } | null {
  if (!fileName.endsWith('_720p.mp4')) return null;
  return parseRenditionPath(fileName);
}

/** 720p and 480p are always produced (and synced); 1080p and 360p only when the source allowed them. */
const OPTIONAL_RENDITIONS = VIDEO_RENDITIONS.filter((r) => r.label !== '720p' && r.label !== '480p');

async function renditionFileExists(filePath: string): Promise<boolean> {
  const url = fileNameToUrl(filePath);
  if (!url || !/^https?:\/\//.test(url)) return false;
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Record the 1080p/360p files the transcode pipeline stored next to a post video's 720p file.
 * The post only references the 720p URL, so a rendition is added only when its file exists.
 * Idempotent: rows already present are skipped.
 */
export async function syncExtraRenditions(videoId: number, originalFile: string): Promise<void> {
  const base = transcodeBase(originalFile);
  if (!base) return;

  const found = await Promise.all(
    OPTIONAL_RENDITIONS.map(async (r) => {
      const filePath = `${base.folder}/${base.base}_${r.label}.mp4`;
      return (await renditionFileExists(filePath)) ? { quality: r.quality, filePath } : null;
    }),
  );
  const rows = found.filter((row): row is NonNullable<typeof row> => row !== null);
  if (rows.length === 0) return;

  await prisma.videoTranscode.createMany({
    data: rows.map((row) => ({ videoId, ...row, status: 'READY' as const })),
    skipDuplicates: true,
  });
}

interface PostVideoSource {
  fileName: string;
  postId: number;
  userId: string;
  uploadedAt: Date;
  post: { content: string | null; description: string | null; category: string | null };
}

async function ensureVideoForMedia(media: PostVideoSource): Promise<void> {
  const existing = await prisma.video.findFirst({
    where: { originalFile: media.fileName },
    select: { id: true, postId: true },
  });

  if (existing) {
    // Video predates the post link (e.g. created before Video.postId existed)
    if (existing.postId === null) {
      await prisma.video.update({ where: { id: existing.id }, data: { postId: media.postId } });
    }
    return;
  }

  const channel = await prisma.channel.findFirst({
    where: { ownerId: media.userId, moderationStatus: 'ACTIVE' },
    select: { id: true },
  });

  const title = media.post.content || media.post.description || 'Post Video';
  const truncatedTitle = title.length > 150 ? title.substring(0, 147) + '...' : title;
  const base = transcodeBase(media.fileName);

  const created = await prisma.video.create({
    data: {
      uploaderId: media.userId,
      title: truncatedTitle,
      description: media.post.description || media.post.content || '',
      status: 'READY',
      visibility: 'PUBLIC',
      originalFile: media.fileName,
      videoFileName: media.fileName,
      thumbnail: base ? `thumbnails/${base.base}_thumb.jpg` : null,
      category: mapToVideoCategory(media.post.category),
      postId: media.postId,
      channelId: channel?.id || null,
      createdAt: media.uploadedAt,
      stats: { create: {} },
      ...(base && {
        transcodes: {
          create: [
            { quality: 'P720', filePath: `${base.folder}/${base.base}_720p.mp4`, status: 'READY' },
            { quality: 'P480', filePath: `${base.folder}/${base.base}_480p.mp4`, status: 'READY' },
          ],
        },
      }),
    },
    select: { id: true },
  });

  await syncExtraRenditions(created.id, media.fileName);
}

/**
 * One-off backfill for post videos synced before 1080p/360p were recorded: probes storage for
 * the missing renditions of every post video that has only its 720p/480p rows.
 */
export async function backfillPostVideoRenditions(): Promise<{ scanned: number; failed: number }> {
  const videos = await prisma.video.findMany({
    where: { postId: { not: null }, originalFile: { endsWith: '_720p.mp4' } },
    select: { id: true, originalFile: true },
  });

  let failed = 0;
  for (const v of videos) {
    try {
      if (v.originalFile) await syncExtraRenditions(v.id, v.originalFile);
    } catch (err) {
      failed++;
      console.error(`[backfillPostVideoRenditions] Error for video ${v.id}:`, err);
    }
  }
  return { scanned: videos.length, failed };
}

const videoMediaSelect = {
  fileName: true,
  postId: true,
  userId: true,
  uploadedAt: true,
  post: { select: { content: true, description: true, category: true } },
} as const;

/** Sync every video on one post. Errors are logged per file and never thrown. */
export async function syncPostVideos(postId: number): Promise<void> {
  const media = await prisma.visualMedia.findMany({
    where: { postId, type: 'VIDEO' },
    select: videoMediaSelect,
  });

  for (const item of media) {
    try {
      await ensureVideoForMedia(item as PostVideoSource);
    } catch (err) {
      console.error(`[syncPostVideos] Error syncing ${item.fileName} for post ${postId}:`, err);
    }
  }
}

/**
 * Sync every active post's video that has no `Video` yet. For the one-off backfill
 * (scripts/backfill-post-videos.ts), not for request paths: it scans the whole table.
 */
export async function syncAllMissingPostVideos(): Promise<{ scanned: number; failed: number }> {
  const media = await prisma.visualMedia.findMany({
    where: { type: 'VIDEO', post: { moderationStatus: 'ACTIVE', videos: { none: {} } } },
    select: videoMediaSelect,
  });

  const unique = new Map(media.map((item) => [item.fileName, item]));
  let failed = 0;
  for (const item of Array.from(unique.values())) {
    try {
      await ensureVideoForMedia(item as PostVideoSource);
    } catch (err) {
      failed++;
      console.error(`[syncAllMissingPostVideos] Error syncing ${item.fileName}:`, err);
    }
  }
  return { scanned: unique.size, failed };
}
