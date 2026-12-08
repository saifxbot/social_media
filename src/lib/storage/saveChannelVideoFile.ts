import { v4 as uuid } from 'uuid';
import fs from 'fs';
import path from 'path';

interface SaveChannelVideoFileParams {
  video: Blob;
  thumbnail?: Blob;
}

interface SaveChannelVideoFileResult {
  videoFileName: string;
  thumbnailFileName: string | null;
  duration: number | null;
}

/**
 * Saves a channel video file and optional thumbnail to local temp storage
 * The video worker will later transcode and upload to Bunny CDN
 */
export async function saveChannelVideoFile({
  video,
  thumbnail,
}: SaveChannelVideoFileParams): Promise<SaveChannelVideoFileResult> {
  const uploadsDir = path.resolve(process.cwd(), 'public/uploads');
  const videosDir = path.join(uploadsDir, 'videos');
  const thumbnailsDir = path.join(uploadsDir, 'thumbnails');

  // Ensure directories exist
  if (!fs.existsSync(videosDir)) {
    fs.mkdirSync(videosDir, { recursive: true });
  }
  if (!fs.existsSync(thumbnailsDir)) {
    fs.mkdirSync(thumbnailsDir, { recursive: true });
  }

  // Process video
  const videoExtension = video.type.split('/')[1] || 'mp4';
  const videoBuffer = Buffer.from(await video.arrayBuffer());
  const videoFileName = `${Date.now()}-${uuid()}.${videoExtension}`;
  const videoPath = path.join(videosDir, videoFileName);

  // Save video locally for processing
  fs.writeFileSync(videoPath, videoBuffer);

  // Process thumbnail if provided
  let thumbnailFileName: string | null = null;
  if (thumbnail) {
    const thumbExtension = thumbnail.type.split('/')[1] || 'jpg';
    thumbnailFileName = `${Date.now()}-${uuid()}.${thumbExtension}`;
    const thumbnailPath = path.join(thumbnailsDir, thumbnailFileName);

    const thumbnailBuffer = Buffer.from(await thumbnail.arrayBuffer());
    fs.writeFileSync(thumbnailPath, thumbnailBuffer);
  }

  const duration: number | null = null;

  return {
    videoFileName: `videos/${videoFileName}`,
    thumbnailFileName: thumbnailFileName ? `thumbnails/${thumbnailFileName}` : null,
    duration,
  };
}
