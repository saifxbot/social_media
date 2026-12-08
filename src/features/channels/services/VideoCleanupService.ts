import { bunnyDelete } from '@/lib/bunny';
import prisma from '@/lib/prisma/prisma';

export class VideoCleanupService {
  /**
   * Clean up a failed video upload
   * Deletes CDN files and video record from database
   */
  static async cleanupFailedUpload(params: {
    videoId?: number;
    videoPath?: string;
    thumbnailPath?: string;
  }): Promise<void> {
    const { videoId, videoPath, thumbnailPath } = params;

    console.log('[VideoCleanup] Starting cleanup:', { videoId, videoPath, thumbnailPath });

    // Delete files from CDN
    if (videoPath) {
      try {
        await bunnyDelete(videoPath);
        console.log('[VideoCleanup] Deleted video from CDN:', videoPath);
      } catch (error) {
        console.error('[VideoCleanup] Failed to delete video from CDN:', error);
      }
    }

    if (thumbnailPath) {
      try {
        await bunnyDelete(thumbnailPath);
        console.log('[VideoCleanup] Deleted thumbnail from CDN:', thumbnailPath);
      } catch (error) {
        console.error('[VideoCleanup] Failed to delete thumbnail from CDN:', error);
      }
    }

    // Delete or mark video as failed in database
    if (videoId) {
      try {
        await prisma.video.update({
          where: { id: videoId },
          data: { status: 'FAILED' },
        });
        console.log('[VideoCleanup] Marked video as FAILED:', videoId);
      } catch (error) {
        // If update fails, try to delete the record
        try {
          await prisma.video.delete({
            where: { id: videoId },
          });
          console.log('[VideoCleanup] Deleted video record:', videoId);
        } catch (deleteError) {
          console.error('[VideoCleanup] Failed to update/delete video record:', deleteError);
        }
      }
    }

    console.log('[VideoCleanup] Cleanup complete');
  }

  /**
   * Clean up videos stuck in UPLOADING status for more than 24 hours
   * Should be run as a scheduled job
   */
  static async cleanupAbandonedUploads(): Promise<number> {
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    console.log('[VideoCleanup] Looking for abandoned uploads older than:', twentyFourHoursAgo);

    // Find videos stuck in UPLOADING status
    const abandonedVideos = await prisma.video.findMany({
      where: {
        status: 'UPLOADING',
        createdAt: {
          lt: twentyFourHoursAgo,
        },
      },
      select: {
        id: true,
        originalFile: true,
        thumbnail: true,
      },
    });

    console.log(`[VideoCleanup] Found ${abandonedVideos.length} abandoned uploads`);

    // Clean up each one
    for (const video of abandonedVideos) {
      await this.cleanupFailedUpload({
        videoId: video.id,
        videoPath: video.originalFile || undefined,
        thumbnailPath: video.thumbnail || undefined,
      });
    }

    return abandonedVideos.length;
  }
}
