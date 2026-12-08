/* eslint-disable */
import { FfprobeData } from 'fluent-ffmpeg';
import path from 'path';
import fs from 'fs';
import ffmpegStatic from 'ffmpeg-static';
// @ts-ignore - no type definitions available
import ffprobeStatic from 'ffprobe-static';
import { bunnyUpload, bunnyDelete } from '@/lib/bunny';
import { hostbrrUpload } from '@/lib/media/hostbrrStorage';
import { deleteTieredMedia, isMediaTieringEnabled, registerMedia } from '@/lib/media/mediaService';
import { isTieredPath, mediaIdForPath, tieredUrl } from '@/lib/media/tiering';
import { isBunnyConfigured } from '@/lib/storage/isBunnyConfigured';
import { VIDEO_RENDITIONS, type VideoRendition } from '@/lib/videoQuality';

// Lazy load ffmpeg
let ffmpegInstance: any = null;

async function getFfmpeg() {
  if (!ffmpegInstance) {
    ffmpegInstance = (await import('fluent-ffmpeg')).default;

    // Set FFmpeg path
    const ffmpegPath = ffmpegStatic as string;
    if (ffmpegPath && fs.existsSync(ffmpegPath)) {
      ffmpegInstance.setFfmpegPath(ffmpegPath);
    } else {
      console.warn('FFmpeg static binary not found, using system FFmpeg');
    }

    // Set FFprobe path
    const ffprobePath = ffprobeStatic.path;
    if (ffprobePath && fs.existsSync(ffprobePath)) {
      ffmpegInstance.setFfprobePath(ffprobePath);
    } else {
      console.warn('FFprobe static binary not found, using system FFprobe');
    }
  }
  return ffmpegInstance;
}

export interface TranscodeResult {
  metadata: {
    width: number;
    height: number;
    duration: number;
    size: number;
  };
  /** Every rendition produced, highest quality first (always includes 720p and 480p). */
  renditions: TranscodedRendition[];
  '720p': {
    local: string;
    cdn: string;
    remotePath: string;
  };
  '480p': {
    local: string;
    cdn: string;
    remotePath: string;
  };
  thumbnail: {
    local: string;
    cdn: string;
    remotePath: string;
  };
}

export interface TranscodedRendition {
  quality: VideoRendition['quality'];
  label: VideoRendition['label'];
  local: string;
  cdn: string;
  remotePath: string;
}

/**
 * Renditions to produce for a source of the given height. 720p and 480p are always
 * produced because existing callers rely on them; 1080p is skipped rather than upscaled.
 */
export function renditionsForSource(sourceHeight: number): VideoRendition[] {
  return VIDEO_RENDITIONS.filter((r) => r.label === '720p' || r.label === '480p' || r.height <= sourceHeight);
}

interface ProgressCallback {
  (quality: string, percent: number): void;
}

export class VideoPipelineCancelledError extends Error {
  constructor(message = 'Video pipeline cancelled') {
    super(message);
    this.name = 'VideoPipelineCancelledError';
  }
}

/**
 * Stores the encoded renditions. With media tiering on they go to the HostBrr box as
 * `media/<base>_<label>.mp4` and are registered with the media Worker (they stay on HostBrr
 * until they get popular); if that fails, or tiering is off, they go to Bunny as before.
 */
export async function uploadRenditions(
  ladder: VideoRendition[],
  localOutputs: string[],
  baseFilename: string,
  durationSec: number,
): Promise<{ remotePath: string; cdn: string }[]> {
  if (isMediaTieringEnabled()) {
    const files = ladder.map((r, i) => ({
      localPath: localOutputs[i],
      remotePath: `media/${baseFilename}_${r.label}.mp4`,
    }));
    // A name the box or the Worker can't take goes to Bunny before anything is uploaded.
    const storable = files.every(({ remotePath }) => {
      try {
        return isTieredPath(remotePath) && Boolean(mediaIdForPath(remotePath));
      } catch {
        return false;
      }
    });
    if (storable) {
      try {
        const sizes = await hostbrrUpload(files);
        const publishedAt = new Date();
        await Promise.all(
          files.map((f, i) => registerMedia(f.remotePath, { sizeBytes: sizes[i], durationSec, publishedAt })),
        );
        return files.map((f) => ({ remotePath: f.remotePath, cdn: tieredUrl(f.remotePath) ?? '' }));
      } catch (err) {
        console.error('[VideoProcessor] HostBrr upload failed; storing renditions on Bunny instead:', err);
        // Nothing will reference what got uploaded or registered: remove it.
        await deleteTieredMedia(files.map((f) => f.remotePath)).catch((cleanupErr) =>
          console.error('[VideoProcessor] Could not remove a half-stored upload from HostBrr:', cleanupErr),
        );
      }
    } else {
      console.error(`[VideoProcessor] "${baseFilename}" can't be stored on HostBrr; storing renditions on Bunny`);
    }
  }
  const remotePaths = ladder.map((r) => `videos/${baseFilename}_${r.label}.mp4`);
  const urls = await Promise.all(remotePaths.map((p, i) => bunnyUpload(localOutputs[i], p)));
  return remotePaths.map((remotePath, i) => ({ remotePath, cdn: urls[i] }));
}

export async function runVideoPipeline(
  inputFile: string,
  onProgress?: ProgressCallback,
  existingThumbnail?: string | null,
  /** When true, kill in-flight ffmpeg and abort the pipeline (admin cancel). */
  isCancelled?: () => boolean | Promise<boolean>,
  options?: { applyModestyBlur?: boolean },
): Promise<TranscodeResult & { modestyBlurred?: boolean }> {
  const ffmpeg = await getFfmpeg();
  let pipelineInput = inputFile;
  let modestyBlurred = false;

  // Permanent modesty blur on the server before transcode (fail-open if tooling missing).
  if (options?.applyModestyBlur !== false) {
    try {
      const { blurUploadInPlace } = await import('@/lib/modesty/serverVideoModestyBlur');
      const blurResult = await blurUploadInPlace(inputFile);
      pipelineInput = blurResult.file;
      modestyBlurred = blurResult.isBlurred;
      if (modestyBlurred) {
        console.log('[VideoProcessor] Server modesty blur applied before transcode');
      }
    } catch (err) {
      console.warn('[VideoProcessor] Server modesty blur skipped:', err);
    }
  }

  const inputPath = path.resolve(process.cwd(), 'public/uploads', pipelineInput);
  console.log('Processing video:', inputPath);

  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }

  const assertNotCancelled = async () => {
    if (isCancelled && (await isCancelled())) {
      throw new VideoPipelineCancelledError();
    }
  };

  const baseFilename = path.parse(pipelineInput).name;
  const uploadsDir = path.resolve(process.cwd(), 'public/uploads');

  const thumbnailPath = path.join(uploadsDir, `${baseFilename}_thumb.jpg`);

  await assertNotCancelled();

  // Extract metadata
  const metadata = await new Promise<{
    width: number;
    height: number;
    duration: number;
    size: number;
  }>((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (err: Error | null, data: FfprobeData) => {
      if (err) return reject(err);
      const video = data.streams.find((s) => s.codec_type === 'video');
      resolve({
        width: video?.width || 0,
        height: video?.height || 0,
        duration: data.format.duration || 0,
        size: data.format.size || 0,
      });
    });
  });
  console.log('Metadata:', metadata);

  async function transcode(rendition: VideoRendition): Promise<string> {
    const res = rendition.label;
    await assertNotCancelled();
    return new Promise((resolve, reject) => {
      const out = path.join(uploadsDir, `${baseFilename}_${res}.mp4`);
      const filter = `scale=-2:${rendition.height}:flags=lanczos`;

      const command = ffmpeg(inputPath)
        .videoCodec('libx264')
        .audioCodec('aac')
        // +faststart moves the MP4 index to the front so playback starts before the
        // whole file has downloaded, from any origin (Bunny, HostBrr or R2).
        .outputOptions(['-vf', filter, '-preset', 'fast', '-crf', '23', '-movflags', '+faststart'])
        .on('progress', (p: { percent?: number }) => {
          const percent = p.percent || 0;
          onProgress?.(res, percent);
          console.log(`${res} progress: ${percent.toFixed(2)}%`);
          // Kill ffmpeg when admin cancels so the BullMQ worker can exit promptly.
          void Promise.resolve(isCancelled?.()).then((cancelled) => {
            if (cancelled) {
              try {
                command.kill('SIGKILL');
              } catch {
                /* ignore */
              }
              reject(new VideoPipelineCancelledError());
            }
          });
        })
        .on('end', () => {
          console.log(`${res} done:`, out);
          resolve(out);
        })
        .on('error', (err: Error) => {
          if (err?.message?.includes('SIGKILL') || err?.message?.includes('killed')) {
            reject(new VideoPipelineCancelledError(err.message));
            return;
          }
          console.error(`${res} error:`, err);
          reject(err);
        })
        .save(out);
    });
  }

  const generateThumbnail = (): Promise<string> => {
    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .on('end', () => {
          console.log('Thumbnail generated:', thumbnailPath);
          resolve(thumbnailPath);
        })
        .on('error', (err: Error) => {
          console.error('Thumbnail error:', err);
          reject(err);
        })
        .screenshots({
          timestamps: ['3'],
          folder: path.dirname(thumbnailPath),
          filename: path.basename(thumbnailPath),
          size: '?x300',
        });
    });
  };

  // Check if user provided a thumbnail
  let thumbPath: string;
  if (existingThumbnail) {
    const existingThumbPath = path.resolve(process.cwd(), 'public/uploads', existingThumbnail);
    if (fs.existsSync(existingThumbPath)) {
      thumbPath = existingThumbPath;
      console.log('Using existing user-uploaded thumbnail:', thumbPath);
    } else {
      console.log('User thumbnail not found, generating from video:', existingThumbPath);
      thumbPath = await generateThumbnail();
    }
  } else {
    // Generate thumbnail from video
    thumbPath = await generateThumbnail();
  }

  // Run transcoding in parallel
  const ladder = renditionsForSource(metadata.height);
  console.log(`[VideoProcessor] Renditions for ${metadata.height}p source:`, ladder.map((r) => r.label).join(', '));
  const localOutputs = await Promise.all(ladder.map((r) => transcode(r)));
  await assertNotCancelled();

  const useBunny = isBunnyConfigured();
  let thumbnailRemotePath: string;
  let urlThumb: string;
  let stored: { remotePath: string; cdn: string }[];

  if (useBunny) {
    // Thumbnails always go to Bunny; renditions go to HostBrr when tiering is on.
    thumbnailRemotePath = `thumbnails/${baseFilename}_thumb.jpg`;
    console.log('Uploading renditions and thumbnail...');
    [urlThumb, stored] = await Promise.all([
      bunnyUpload(thumbPath, thumbnailRemotePath),
      uploadRenditions(ladder, localOutputs, baseFilename, metadata.duration),
    ]);

    // Local copies are only a staging area once remote storage has the files.
    console.log('Cleaning up local files...');
    await Promise.all([
      fs.promises.unlink(inputPath).catch(() => {}),
      ...localOutputs.map((out) => fs.promises.unlink(out).catch(() => {})),
      fs.promises.unlink(thumbPath).catch(() => {}),
    ]);
  } else {
    // Dev fallback: keep files under public/uploads and serve via Next static.
    console.warn(
      '[VideoProcessor] Bunny CDN is not configured — keeping transcodes in public/uploads. ' +
        'Set real BUNNY_STORAGE_ZONE, BUNNY_API_KEY and BUNNY_CDN_BASE for CDN uploads.',
    );
    thumbnailRemotePath = `uploads/${baseFilename}_thumb.jpg`;
    const desiredThumb = path.join(uploadsDir, `${baseFilename}_thumb.jpg`);
    if (thumbPath !== desiredThumb && fs.existsSync(thumbPath)) {
      await fs.promises.copyFile(thumbPath, desiredThumb);
      thumbPath = desiredThumb;
    }
    urlThumb = `/${thumbnailRemotePath}`;
    stored = ladder.map((r) => ({
      remotePath: `uploads/${baseFilename}_${r.label}.mp4`,
      cdn: `/uploads/${baseFilename}_${r.label}.mp4`,
    }));
  }

  const renditions: TranscodedRendition[] = ladder.map((r, i) => ({
    quality: r.quality,
    label: r.label,
    local: localOutputs[i],
    cdn: stored[i].cdn,
    remotePath: stored[i].remotePath,
  }));
  const byLabel = (label: VideoRendition['label']) => renditions.find((r) => r.label === label)!;

  return {
    metadata,
    renditions,
    '720p': byLabel('720p'),
    '480p': byLabel('480p'),
    thumbnail: {
      local: thumbPath,
      cdn: urlThumb,
      remotePath: thumbnailRemotePath,
    },
    modestyBlurred,
  };
}
