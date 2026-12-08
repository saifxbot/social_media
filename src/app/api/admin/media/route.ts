import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'media.view');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const whereClause: any = {};
    if (status) {
      whereClause.status = status;
    }

    const [transcodes, totalCount] = await Promise.all([
      prisma.videoTranscode.findMany({
        where: whereClause,
        include: {
          video: {
            select: {
              id: true,
              title: true,
              duration: true,
              originalFile: true,
              thumbnail: true,
              status: true,
              uploader: { select: { id: true, username: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.videoTranscode.count({ where: whereClause }),
    ]);

    // Format media asset info safely without exposing secrets
    const formattedMedia = transcodes.map((t) => ({
      jobId: t.id,
      videoId: t.videoId,
      videoTitle: t.video?.title || 'Untitled',
      quality: t.quality,
      filePath: t.filePath,
      status: t.status,
      failureReason: t.failureReason ?? null,
      sizeBytes: t.sizeBytes || 0,
      createdAt: t.createdAt,
      uploader: t.video?.uploader?.username || 'Unknown',
      duration: t.video?.duration || 0,
      videoStatus: t.video?.status,
    }));

    return NextResponse.json({
      mediaJobs: formattedMedia,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch media jobs', details: error.message }, { status: 500 });
  }
}
