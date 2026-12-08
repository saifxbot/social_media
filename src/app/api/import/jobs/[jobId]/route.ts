import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { ImportJobFileStatus } from '@prisma/client';

export async function GET(req: NextRequest, props: { params: Promise<{ jobId: string }> }) {
  const params = await props.params;
  const jobId = params.jobId?.trim();

  if (!jobId) {
    return NextResponse.json({ error: 'jobId is required' }, { status: 400 });
  }

  const userId = await getUserId(req);
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const job = await prisma.importJob.findFirst({
    where: {
      id: jobId,
      userId: userId,
    },
    include: {
      files: {
        select: {
          id: true,
          originalName: true,
          status: true,
          error: true,
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 });
  }

  const totalFiles = job.files.length;
  const completedFiles = job.files.filter((f) => f.status === ImportJobFileStatus.done).length;
  const failedFiles = job.files.filter((f) => f.status === ImportJobFileStatus.failed).length;
  const pendingFiles = job.files.filter((f) =>
    [ImportJobFileStatus.pending, ImportJobFileStatus.uploading].includes(f.status as any),
  ).length;

  return NextResponse.json({
    id: job.id,
    status: job.status,
    totalFiles,
    completedFiles,
    failedFiles,
    pendingFiles,
    files: job.files,
    createdAt: job.createdAt,
  });
}
