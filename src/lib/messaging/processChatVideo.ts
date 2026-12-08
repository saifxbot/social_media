import 'server-only';

import fs from 'fs';
import fsPromises from 'fs/promises';
import os from 'os';
import path from 'path';
import ffmpegStatic from 'ffmpeg-static';
// @ts-ignore - no type definitions available
import ffprobeStatic from 'ffprobe-static';
import { chatVideoPosterFileName } from '@/lib/messaging/mediaUrl';

const MAX_DURATION_SEC = 30;

async function getFfmpeg() {
  const ffmpeg = (await import('fluent-ffmpeg')).default;
  if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
    ffmpeg.setFfmpegPath(ffmpegStatic);
  }
  if (ffprobeStatic?.path && fs.existsSync(ffprobeStatic.path)) {
    ffmpeg.setFfprobePath(ffprobeStatic.path);
  }
  return ffmpeg;
}

function probeDurationSec(inputPath: string): Promise<number> {
  return getFfmpeg().then(
    (ffmpeg) =>
      new Promise((resolve, reject) => {
        ffmpeg.ffprobe(inputPath, (err: Error | null, data: { format?: { duration?: number } }) => {
          if (err) return reject(err);
          resolve(Math.round(data.format?.duration || 0));
        });
      }),
  );
}

function transcodeToMp4(inputPath: string, outputPath: string): Promise<void> {
  return getFfmpeg().then(
    (ffmpeg) =>
      new Promise((resolve, reject) => {
        ffmpeg(inputPath)
          .outputOptions([
            '-map',
            '0:v:0',
            '-map',
            '0:a:0?',
            '-c:v',
            'libx264',
            '-vf',
            'scale=-2:720:force_original_aspect_ratio=decrease',
            '-preset',
            'veryfast',
            '-crf',
            '28',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-movflags',
            '+faststart',
            '-y',
          ])
          .output(outputPath)
          .on('end', () => resolve())
          .on('error', (err: Error) => reject(err))
          .run();
      }),
  );
}

function extractPoster(inputPath: string, outputPath: string): Promise<void> {
  return getFfmpeg().then(
    (ffmpeg) =>
      new Promise((resolve, reject) => {
        ffmpeg(inputPath)
          .on('end', () => resolve())
          .on('error', (err: Error) => reject(err))
          .screenshots({
            timestamps: ['0.5'],
            folder: path.dirname(outputPath),
            filename: path.basename(outputPath),
            size: '?x720',
          });
      }),
  );
}

export class ChatVideoTooLongError extends Error {
  constructor() {
    super('Video must be 30 seconds or shorter');
    this.name = 'ChatVideoTooLongError';
  }
}

export type ProcessedChatVideo = {
  videoBuffer: Buffer;
  videoRelativePath: string;
  posterBuffer: Buffer | null;
  posterRelativePath: string | null;
};

/**
 * Transcode chat video to H.264 MP4 + JPEG poster for Bunny Storage.
 * Throws ChatVideoTooLongError when duration exceeds the cap.
 */
export async function processChatVideoForBunny(
  inputBuffer: Buffer,
  inputExt: string,
  baseName: string,
): Promise<ProcessedChatVideo> {
  const videoRelativePath = `messages/${baseName}.mp4`;
  const posterRelativePath = chatVideoPosterFileName(videoRelativePath);
  const tmpDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'chat-vid-'));
  const inputPath = path.join(tmpDir, `input.${inputExt.replace(/^\./, '') || 'bin'}`);
  const outputPath = path.join(tmpDir, 'output.mp4');
  const posterPath = path.join(tmpDir, 'poster.jpg');

  try {
    await fsPromises.writeFile(inputPath, new Uint8Array(inputBuffer));

    const duration = await probeDurationSec(inputPath).catch(() => 0);
    if (duration > MAX_DURATION_SEC) {
      throw new ChatVideoTooLongError();
    }

    await transcodeToMp4(inputPath, outputPath);
    const videoBuffer = await fsPromises.readFile(outputPath);

    let posterBuffer: Buffer | null = null;
    try {
      await extractPoster(outputPath, posterPath);
      posterBuffer = await fsPromises.readFile(posterPath);
    } catch {
      posterBuffer = null;
    }

    return {
      videoBuffer,
      videoRelativePath,
      posterBuffer,
      posterRelativePath: posterBuffer ? posterRelativePath : null,
    };
  } finally {
    await fsPromises.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
