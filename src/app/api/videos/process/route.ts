import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { UserLifecycleType } from '@prisma/client';
import { runVideoPipeline } from '@/lib/videoProcessor';
import { getServerUser } from '@/lib/getServerUser';
import { verifyVideoUploadToken } from '@/lib/auth/videoUploadToken';
import { recordLifecycleEventOnce } from '@/lib/analytics/recordLifecycleEvent';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(req: NextRequest) {
  try {
    const [user] = await getServerUser();

    if (!user?.id) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const { filename, uploadToken } = await req.json();

    if (typeof filename !== 'string' || typeof uploadToken !== 'string') {
      return NextResponse.json(
        { success: false, error: 'No filename provided' },
        { status: 400 },
      );
    }

    if (
      path.basename(filename) !== filename ||
      !verifyVideoUploadToken(user.id, filename, uploadToken)
    ) {
      return NextResponse.json(
        { success: false, error: 'Forbidden' },
        { status: 403 },
      );
    }

    const result = await runVideoPipeline(filename);
    await recordUserActivation(user.id, 'video_published');

    // Persist FIRST_VIDEO lifecycle milestone for onboarding funnel reporting.
    // Keep analytics isolated so lifecycle persistence can never turn a
    // successful video processing operation into a failed request.
    try {
      await recordLifecycleEventOnce({
        userId: user.id,
        eventType: UserLifecycleType.FIRST_VIDEO,
        metadata: {
          filename,
        },
      });
    } catch (error) {
      console.error(
        `[POST /api/videos/process] Failed to record FIRST_VIDEO lifecycle event for user ${user.id}:`,
        error,
      );
    }

    return NextResponse.json({
      success: true,
      result,
    });
  } catch (error) {
    console.error('Processing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Processing failed',
      },
      { status: 500 },
    );
  }
}
