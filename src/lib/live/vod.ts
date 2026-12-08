import prisma from '@/lib/prisma/prisma';
import { stopRecording } from './ome';
import { bunnyUpload } from '@/lib/bunny';
import { VideoCategory } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import ffmpegStatic from 'ffmpeg-static';
// @ts-ignore
import ffprobeStatic from 'ffprobe-static';

// Helper to load ffmpeg
async function getFfmpeg() {
  const ffmpegInstance = (await import('fluent-ffmpeg')).default;
  if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
    ffmpegInstance.setFfmpegPath(ffmpegStatic);
  }
  if (ffprobeStatic.path && fs.existsSync(ffprobeStatic.path)) {
    ffmpegInstance.setFfprobePath(ffprobeStatic.path);
  }
  return ffmpegInstance;
}

async function generateThumbnail(inputPath: string, outputPath: string): Promise<string> {
  const ffmpeg = await getFfmpeg();
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .on('end', () => {
        console.log('[VOD] Thumbnail generated:', outputPath);
        resolve(outputPath);
      })
      .on('error', (err: Error) => {
        console.error('[VOD] Thumbnail error:', err);
        reject(err);
      })
      .screenshots({
        timestamps: ['3'],
        folder: path.dirname(outputPath),
        filename: path.basename(outputPath),
        size: '?x300',
      });
  });
}

async function getVideoDuration(inputPath: string): Promise<number> {
  const ffmpeg = await getFfmpeg();
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (err: any, data: any) => {
      if (err) return reject(err);
      resolve(Math.round(data.format.duration || 0));
    });
  });
}

function mapToVideoCategory(cat: string | null): VideoCategory {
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
 * Handles ending the live stream and starting the VOD recording processing.
 * Can be safely called from both webhook unpublish and API stop.
 */
export async function handleStreamEnd(streamKey: string) {
  // 1. Find the LiveStream record
  const liveStream = await prisma.liveStream.findUnique({
    where: { streamKey },
    include: {
      post: true,
    },
  });

  if (!liveStream) {
    console.warn(`[VOD Integration] Live stream not found for key: ${streamKey}`);
    return null;
  }

  if (liveStream.status === 'ENDED') {
    console.log(`[VOD Integration] Stream ${streamKey} is already ENDED. Skipping.`);
    return liveStream;
  }

  console.log(`[VOD Integration] Ending stream ${streamKey} and triggering VOD workflow.`);

  // 2. Set stream status to ENDED atomically
  const updatedStream = await prisma.liveStream.update({
    where: { id: liveStream.id },
    data: {
      status: 'ENDED',
      endedAt: new Date(),
    },
    select: {
      id: true,
      title: true,
      status: true,
      startedAt: true,
      endedAt: true,
      peakViewers: true,
      viewerCount: true,
      postId: true,
      userId: true,
      channelId: true,
    },
  });

  // 3. Command OME to stop/finalize recording
  await stopRecording(streamKey);

  // 4. Run the VOD upload/processing block asynchronously
  (async () => {
    try {
      // Wait 3 seconds for file handles to close and flush
      await new Promise((resolve) => setTimeout(resolve, 3000));

      const recordsDir = path.join(process.cwd(), 'infra', 'ome', 'records');
      const recordFilePath = path.join(recordsDir, `${streamKey}.mp4`);
      const recordXmlPath = path.join(recordsDir, `${streamKey}.xml`);

      if (fs.existsSync(recordFilePath)) {
        console.log(`[VOD Integration] Found recorded file at: ${recordFilePath}`);

        const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }

        const localVideoPath = path.join(uploadsDir, `${streamKey}.mp4`);
        const localThumbPath = path.join(uploadsDir, `${streamKey}_thumb.jpg`);

        // Copy recorded file to public uploads
        fs.copyFileSync(recordFilePath, localVideoPath);

        // Delete OME original files
        fs.unlinkSync(recordFilePath);
        if (fs.existsSync(recordXmlPath)) {
          fs.unlinkSync(recordXmlPath);
        }

        // Get video duration
        const duration = await getVideoDuration(localVideoPath).catch(() => 0);

        // Generate thumbnail
        await generateThumbnail(localVideoPath, localThumbPath).catch(() => {});

        console.log('[VOD Integration] Uploading video to BunnyCDN posts/ folder...');
        const remoteVideoPath = `posts/${streamKey}.mp4`;
        await bunnyUpload(localVideoPath, remoteVideoPath);
        console.log(`[VOD Integration] Successfully uploaded video to BunnyCDN: ${remoteVideoPath}`);

        let remoteThumbPath: string | null = null;
        if (fs.existsSync(localThumbPath)) {
          console.log('[VOD Integration] Uploading thumbnail to BunnyCDN thumbnails/ folder...');
          remoteThumbPath = `thumbnails/${streamKey}_thumb.jpg`;
          await bunnyUpload(localThumbPath, remoteThumbPath);
          console.log(`[VOD Integration] Successfully uploaded thumbnail to BunnyCDN: ${remoteThumbPath}`);
        }

        // Create Video record (status READY since it's uploaded directly)
        const video = await prisma.video.create({
          data: {
            uploaderId: updatedStream.userId,
            channelId: updatedStream.channelId,
            title: updatedStream.title,
            description:
              liveStream.description ||
              `Live stream replay from ${new Date(liveStream.startedAt || liveStream.createdAt).toLocaleDateString()}`,
            status: 'READY',
            visibility: 'PUBLIC',
            originalFile: `${streamKey}.mp4`,
            videoFileName: `${streamKey}.mp4`,
            thumbnail: remoteThumbPath,
            duration,
            category: mapToVideoCategory(liveStream.post?.category),
            createdAt: new Date(),
            postId: updatedStream.postId,
          },
        });

        // Create video stats
        await prisma.videoStats.create({
          data: {
            videoId: video.id,
          },
        });

        // Link video to post and convert postType to VIDEO
        if (updatedStream.postId) {
          await prisma.visualMedia.create({
            data: {
              type: 'VIDEO',
              fileName: `${streamKey}.mp4`,
              postId: updatedStream.postId,
              userId: updatedStream.userId,
            },
          });

          await prisma.post.update({
            where: { id: updatedStream.postId },
            data: {
              postType: 'VIDEO',
            },
          });

          console.log(`[VOD Integration] Converted Post ${updatedStream.postId} to VIDEO post type`);
        }

        // Clean up local temp files
        if (fs.existsSync(localVideoPath)) fs.unlinkSync(localVideoPath);
        if (fs.existsSync(localThumbPath)) fs.unlinkSync(localThumbPath);

        console.log(`[VOD Integration] Successfully processed VOD for stream: ${streamKey}`);
      } else {
        console.log(`[VOD Integration] No recording file found at ${recordFilePath}. Ended without VOD.`);
        if (fs.existsSync(recordXmlPath)) {
          fs.unlinkSync(recordXmlPath);
        }
      }
    } catch (err) {
      console.error(`[VOD Integration] Error processing VOD for stream ${streamKey}:`, err);
    }
  })();

  return updatedStream;
}
