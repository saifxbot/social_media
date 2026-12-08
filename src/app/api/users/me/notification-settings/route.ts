import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let settings = await prisma.userNotificationSetting.findUnique({
      where: { userId },
    });

    if (!settings) {
      settings = await prisma.userNotificationSetting.create({
        data: {
          userId,
          subscriptions: true,
          comments: true,
          likes: true,
          mentions: true,
        },
      });
    }

    return NextResponse.json({ settings });
  } catch (error) {
    console.error('Error fetching notification settings:', error);
    return NextResponse.json({ error: 'Failed to fetch notification settings' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { subscriptions, comments, likes, mentions } = body;

    const settings = await prisma.userNotificationSetting.upsert({
      where: { userId },
      update: {
        ...(typeof subscriptions === 'boolean' && { subscriptions }),
        ...(typeof comments === 'boolean' && { comments }),
        ...(typeof likes === 'boolean' && { likes }),
        ...(typeof mentions === 'boolean' && { mentions }),
      },
      create: {
        userId,
        subscriptions: subscriptions ?? true,
        comments: comments ?? true,
        likes: likes ?? true,
        mentions: mentions ?? true,
      },
    });

    return NextResponse.json({ settings });
  } catch (error) {
    console.error('Error updating notification settings:', error);
    return NextResponse.json({ error: 'Failed to update notification settings' }, { status: 500 });
  }
}
