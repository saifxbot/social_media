import { NextResponse } from 'next/server';
import { UserLifecycleType } from '@prisma/client';

import { getServerUser } from '@/lib/getServerUser';
import { recordLifecycleEventOnce } from '@/lib/analytics/recordLifecycleEvent';

export async function POST() {
  const [user] = await getServerUser();

  if (!user?.id) {
    return NextResponse.json(
      {
        success: false,
        error: 'Unauthorized',
      },
      { status: 401 },
    );
  }

  try {
    const result = await recordLifecycleEventOnce({
      userId: user.id,
      eventType: UserLifecycleType.ONBOARDING_STARTED,
      metadata: {
        source: 'profile_setup',
      },
    });

    return NextResponse.json({
      success: true,
      created: result.created,
    });
  } catch (error) {
    console.error(
      '[POST /api/analytics/lifecycle/onboarding-started] Failed to record lifecycle event:',
      error,
    );

    return NextResponse.json(
      {
        success: false,
        error: 'Failed to record onboarding lifecycle event',
      },
      { status: 500 },
    );
  }
}