import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';

export async function PATCH(
  request: Request,
  props: {
    params: Promise<{
      userId: string;
    }>;
  }
) {
  try {
    const { userId } = await props.params;

    console.log('PATCH userId:', userId);

    const [user] = await getServerUser();

    console.log('Logged in user:', user);

    if (!user || user.id !== userId) {
      console.log('Unauthorized:', {
        loggedInUserId: user?.id,
        requestedUserId: userId,
      });

      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const result = await prisma.activity.updateMany({
      where: {
        targetUserId: user.id,
      },
      data: {
        isNotificationRead: true,
      },
    });

    console.log('Updated notifications:', result);

    return NextResponse.json({
      success: true,
      count: result.count,
    });
  } catch (error) {
    console.error('MARK ALL NOTIFICATIONS READ ERROR:', error);

    return NextResponse.json(
      {
        error: 'Internal Server Error',
      },
      { status: 500 }
    );
  }
}