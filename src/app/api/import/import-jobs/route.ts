import { NextRequest } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { Queue } from 'bullmq';
import { getRedisQueue } from '@/lib/redis/redisQueue';
import { getGoogleAccessToken } from '@/lib/gauth';
import { decrypt } from '@/lib/crypto/tokenCrypto';
import { ImportJobFileStatus, ImportJobStatus, VideoSource } from '@prisma/client';

const importQueue = new Queue('importQueue', {
  connection: getRedisQueue(),
});

export async function POST(req: NextRequest) {
  try {
    const userId = await getUserId(req);

    if (!userId) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const dbUser = await prisma.user.findFirst({
      where: { id: userId },
    });

    const body = await req.json();
    const { files } = body;

    if (!files?.length) {
      return Response.json({ error: 'Invalid payload' }, { status: 400 });
    }

    // Enforce 1 active job per user (MVP rule)
    const activeJob = await prisma.importJob.findFirst({
      where: {
        userId: userId,
        status: { in: [ImportJobStatus.queued, ImportJobStatus.processing] },
      },
      select: { id: true },
    });

    if (activeJob) {
      return Response.json({ error: 'Another import job is already running' }, { status: 409 });
    }

    // Get channel
    const channel = await prisma.channel.findFirst({
      where: { ownerId: userId },
      select: { id: true },
    });

    if (!channel) {
      return Response.json({ error: 'Channel not found' }, { status: 404 });
    }

    const channelId = channel.id;

    let decryptedRefreshToken = decrypt(dbUser?.googleRefreshToken!);

    const accessToken = await getGoogleAccessToken(decryptedRefreshToken);
    if (!accessToken) {
      throw new Error('Error getting access token');
    }

    // 1. Create job + files
    const job = await prisma.importJob.create({
      data: {
        userId: userId,
        channelId,
        source: VideoSource.GDRIVE,
        status: ImportJobStatus.queued,
        totalFiles: files.length,
        completedFiles: 0,
        files: {
          create: files.map((f: any) => ({
            gdriveFileId: f.gdriveFileId,
            originalName: f.originalName || f.name,
            mimeType: f.mimeType,
            size: f.sizeBytes ? BigInt(f.sizeBytes) : undefined,

            contentType: f.contentType,
            parentName: f.parentName,
            playlistName: f.playlistName,
            thumbnailUrl: f.thumbnailUrl,
            modifiedTime: f.modifiedTime ? new Date(f.modifiedTime) : undefined,

            status: ImportJobFileStatus.pending,
          })),
        },
      },
      include: { files: true },
    });

    // 2. Enqueue one queue job per file (scalable + idempotent)
    for (const file of job.files) {
      await importQueue.add(
        'import_video',
        {
          type: 'import_video',
          importJobId: job.id,
          importJobFileId: file.id,
        },
        {
          jobId: `import:${job.id}:${file.id}`, // prevents duplicates
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 5000,
          },
          removeOnComplete: true,
          removeOnFail: false,
        },
      );
    }

    return Response.json({ jobId: job.id }, { status: 201 });
  } catch (error) {
    console.error('Create import job failed:', error);
    return Response.json({ error: 'Internal server error' }, { status: 500 });
  }
}
