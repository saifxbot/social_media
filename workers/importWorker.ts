import 'dotenv/config'; // must be FIRST line

import { Worker, Job } from 'bullmq';
import { ImportJobStatus, PrismaClient, VideoSource } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { getRedisQueue } from '@/lib/redis/redisQueue';
import { v4 as uuid } from 'uuid';
import { Readable, Transform } from 'stream';
import type { ImportVideoJob } from './jobs';
import { VideoStatus, VideoVisibility } from '@prisma/client';
import { decrypt } from '@/lib/crypto/tokenCrypto';
import { getGoogleAccessToken } from '@/lib/gauth';
import { ImportJobFileStatus } from '@prisma/client';

/* ---------------- Prisma ---------------- */

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

/* ---------------- Progress Tracking Stream ---------------- */

class ProgressStream extends Transform {
  private bytesTransferred = 0;

  constructor(
    private totalBytes: number,
    private onProgress: (bytes: number, total: number) => void,
  ) {
    super();
  }

  _transform(chunk: any, encoding: string, callback: Function) {
    this.bytesTransferred += chunk.length;
    this.onProgress(this.bytesTransferred, this.totalBytes);
    this.push(chunk);
    callback();
  }
}

/* ---------------- Progress Tracker ---------------- */

class UploadProgressTracker {
  private lastUpdate = 0;
  private readonly THROTTLE_MS = 1000; // Update DB every 1 second

  constructor(
    private fileId: string,
    private prisma: PrismaClient,
  ) {}

  async updateProgress(bytes: number, total: number): Promise<void> {
    const now = Date.now();

    if (now - this.lastUpdate > this.THROTTLE_MS) {
      this.lastUpdate = now;
      const percent = Math.floor((bytes / total) * 100);

      await this.prisma.importJobFile.update({
        where: { id: this.fileId },
        data: {
          uploadProgress: percent,
          bytesUploaded: bytes,
        },
      });

      console.log(
        `[Progress] File ${this.fileId}: ${percent}% (${this.formatBytes(bytes)}/${this.formatBytes(total)})`,
      );
    }
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  }
}

/* ---------------- Bunny Service ---------------- */

class BunnyService {
  private config = {
    storageZone: process.env.BUNNY_STORAGE_ZONE!,
    apiKey: process.env.BUNNY_API_KEY!,
    cdnBase: process.env.BUNNY_CDN_BASE!,
  };

  async uploadStream(stream: Readable, remotePath: string): Promise<string> {
    const url = `https://storage.bunnycdn.com/${this.config.storageZone}/${remotePath}`;

    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        AccessKey: this.config.apiKey,
        'Content-Type': 'application/octet-stream',
      },
      body: stream as any,
      // @ts-ignore
      duplex: 'half',
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Bunny upload failed: ${res.status} ${text}`);
    }

    return `${this.config.cdnBase}/${remotePath}`;
  }
}

/* ---------------- Google Drive Service ---------------- */

class GoogleDriveService {
  constructor(private accessToken: string) {}

  async getFileMetadata(fileId: string): Promise<{ size: number; name: string }> {
    const metaUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?fields=size,name`;

    const metaRes = await fetch(metaUrl, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });

    if (!metaRes.ok) {
      const text = await metaRes.text();
      throw new Error(`Failed to get file metadata: ${metaRes.status} ${text}`);
    }

    const metadata = await metaRes.json();
    return {
      size: parseInt(metadata.size || '0'),
      name: metadata.name || 'unknown',
    };
  }

  async downloadFileStream(fileId: string): Promise<ReadableStream> {
    const driveUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;

    const driveRes = await fetch(driveUrl, {
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
    });

    if (!driveRes.ok || !driveRes.body) {
      const text = await driveRes.text();
      throw new Error(`Drive download failed (${driveRes.status}): ${text}`);
    }

    return driveRes.body;
  }
}

/* ---------------- Error Utilities ---------------- */

class ErrorHandler {
  static isPermanentError(error: any): boolean {
    const msg = error?.message ?? String(error);

    return (
      msg.includes('not found') ||
      msg.includes('permission') ||
      msg.includes('invalid') ||
      msg.includes('Bunny upload failed') ||
      msg.includes('Failed to get file metadata')
    );
  }
}

/* ---------------- Import Job Manager ---------------- */

class ImportJobManager {
  constructor(private prisma: PrismaClient) {}

  async markJobAsProcessing(importJobId: string): Promise<void> {
    await this.prisma.importJob.updateMany({
      where: {
        id: importJobId,
        status: ImportJobStatus.queued,
      },
      data: {
        status: ImportJobStatus.processing,
        startedAt: new Date(),
      },
    });
  }

  async incrementCompletedFiles(importJobId: string): Promise<void> {
    await this.prisma.importJob.update({
      where: { id: importJobId },
      data: {
        completedFiles: { increment: 1 },
      },
    });
  }

  async updateStatusIfComplete(importJobId: string): Promise<void> {
    const job = await this.prisma.importJob.findUnique({
      where: { id: importJobId },
      include: {
        files: {
          select: { status: true },
        },
      },
    });

    if (!job) return;

    const statuses = job.files.map((f) => f.status);

    const allFinished = statuses.every((s) => s === ImportJobFileStatus.done || s === ImportJobFileStatus.failed);

    if (!allFinished) return;

    const anyFailed = statuses.some((s) => s === ImportJobFileStatus.failed);

    await this.prisma.importJob.update({
      where: { id: importJobId },
      data: {
        status: anyFailed ? ImportJobStatus.failed : ImportJobStatus.completed,
        finishedAt: new Date(),
      },
    });

    console.log(`✅ ImportJob ${importJobId} completed → ${anyFailed ? 'FAILED' : 'DONE'}`);
  }
}

/* ---------------- Video Import Processor ---------------- */

class VideoImportProcessor {
  private bunnyService = new BunnyService();
  private jobManager: ImportJobManager;

  constructor(private prisma: PrismaClient) {
    this.jobManager = new ImportJobManager(prisma);
  }

  async process(jobData: ImportVideoJob): Promise<{ success: boolean; videoId?: string }> {
    const { importJobId, importJobFileId } = jobData;

    // Fetch import job to get userId
    const importJob = await this.prisma.importJob.findFirst({
      where: { id: importJobId.toString() },
    });

    if (!importJob) {
      throw new Error(`ImportJob ${importJobId} not found`);
    }

    // Fetch file details
    const file = await this.prisma.importJobFile.findUnique({
      where: { id: importJobFileId.toString() },
      include: { job: true },
    });

    if (!file || !file.job) {
      throw new Error(`ImportJobFile ${importJobFileId} not found`);
    }

    // Mark parent job as processing
    await this.jobManager.markJobAsProcessing(importJobId.toString());

    // Mark file as uploading
    await this.prisma.importJobFile.update({
      where: { id: file.id },
      data: {
        status: ImportJobFileStatus.uploading,
        uploadProgress: 0,
        bytesUploaded: 0,
      },
    });

    // Get user and access token
    const user = await this.prisma.user.findUnique({
      where: { id: importJob.userId },
    });

    if (!user) {
      throw new Error('No user found for this import job');
    }

    if (!user.googleRefreshToken) {
      throw new Error('User has no Google refresh token');
    }

    const refreshToken = decrypt(user.googleRefreshToken);
    const accessToken = await getGoogleAccessToken(refreshToken);

    // Initialize Google Drive service
    const driveService = new GoogleDriveService(accessToken);

    // Get file metadata (size needed for progress tracking)
    const metadata = await driveService.getFileMetadata(file.gdriveFileId);
    const fileSize = metadata.size;

    console.log(`[+] Downloading ${metadata.name} (${this.formatBytes(fileSize)}) from Google Drive...`);

    // Download file stream from Google Drive
    const webStream = await driveService.downloadFileStream(file.gdriveFileId);
    const nodeStream = Readable.fromWeb(webStream as any);

    // Setup progress tracking
    const progressTracker = new UploadProgressTracker(file.id, this.prisma);

    const progressStream = new ProgressStream(fileSize, (bytes, total) => progressTracker.updateProgress(bytes, total));

    // Pipe through progress tracker
    const trackedStream = nodeStream.pipe(progressStream);

    // Determine file extension and generate remote path
    const extension = file.originalName?.split('.').pop()?.toLowerCase() || 'mp4';
    const videoFileName = `${Date.now()}-${uuid()}.${extension}`;
    const remotePath = `videos/${videoFileName}`;

    console.log(`[+] Uploading to Bunny: ${remotePath}`);

    // Upload to Bunny with progress tracking
    await this.bunnyService.uploadStream(trackedStream, remotePath);

    // Final progress update to ensure 100%
    await this.prisma.importJobFile.update({
      where: { id: file.id },
      data: {
        uploadProgress: 100,
        bytesUploaded: fileSize,
      },
    });

    console.log(`[+] Upload complete: ${remotePath}`);

    // Create video record
    const video = await this.prisma.video.create({
      data: {
        channelId: file.job.channelId,
        uploaderId: file.job.userId,

        // Title from original name, fallback to contentType-aware default
        title:
          file.originalName?.replace(/\.[^/.]+$/, '') ||
          (file.contentType === 'short' ? 'Untitled Short' : 'Untitled Video'),

        // File info
        originalFile: remotePath,
        originalFileName: file.originalName,
        fileSize: file.size,
        mimeType: file.mimeType,

        // Source tracking
        source: VideoSource.GDRIVE,
        sourceFileId: file.gdriveFileId,
        sourceMetadata: {
          parentName: file.parentName,
          playlistName: file.playlistName,
          thumbnailUrl: file.thumbnailUrl,
          contentType: file.contentType,
          gdriveModifiedTime: file.modifiedTime,
          importJobId: file.jobId,
          importJobFileId: file.id,
        },

        // Use GDrive thumbnail if available
        thumbnail: file.thumbnailUrl || undefined,

        // Status
        status: VideoStatus.READY,
        visibility: VideoVisibility.PUBLIC,
        importedAt: new Date(),
      },
    });

    // Mark file as done
    await this.prisma.importJobFile.update({
      where: { id: file.id },
      data: {
        status: ImportJobFileStatus.done,
        videoId: Number(video.id),
      },
    });

    // Increment completed files count
    await this.jobManager.incrementCompletedFiles(importJobId.toString());

    // Check if entire import job is complete
    await this.jobManager.updateStatusIfComplete(importJobId.toString());

    return { success: true, videoId: video.id.toString() };
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
  }
}

/* ---------------- Worker ---------------- */

const processor = new VideoImportProcessor(prisma);

new Worker<ImportVideoJob>(
  'importQueue',
  async (job: Job<ImportVideoJob>) => {
    console.log('[+] IMPORT WORKER RECEIVED JOB:', job.id, job.data);

    const { importJobId, importJobFileId } = job.data;
    const attempt = job.attemptsMade + 1;

    console.log(`[+] Import job ${job.id} (attempt ${attempt}) → file ${importJobFileId}`);

    try {
      return await processor.process(job.data);
    } catch (error) {
      console.error(`Import failed for file ${importJobFileId}`, error);

      if (ErrorHandler.isPermanentError(error)) {
        await prisma.importJobFile.update({
          where: { id: importJobFileId.toString() },
          data: {
            status: ImportJobFileStatus.failed,
            error: (error as Error).message,
          },
        });

        const jobManager = new ImportJobManager(prisma);
        await jobManager.updateStatusIfComplete(importJobId.toString());

        return { success: false, permanent: true };
      }

      // Transient error → retry
      throw error;
    }
  },
  {
    connection: getRedisQueue(),
    concurrency: 3,

    settings: {
      backoffStrategy(attempts) {
        return Math.min(5000 * 2 ** attempts, 30000);
      },
    },

    limiter: {
      max: 3,
      duration: 1000,
    },

    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 200 },
  },
);

console.log('[+] Import queue worker started with progress tracking…');
