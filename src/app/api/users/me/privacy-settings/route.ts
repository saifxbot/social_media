import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';

const defaultDatabaseSettings = {
  privateSubscriptions: true,
  allowMentions: true,
  activityOnChannel: true,
};

const updatePrivacySettingsSchema = z
  .object({
    showSubscriptions: z.boolean().optional(),
    allowMentions: z.boolean().optional(),
    activityOnChannel: z.boolean().optional(),
  })
  .strict()
  .refine((settings) => Object.keys(settings).length > 0, 'At least one privacy setting is required');

export async function GET(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const settings = await prisma.userPrivacySetting.findUnique({
      where: { userId },
      select: {
        privateSubscriptions: true,
        allowMentions: true,
        activityOnChannel: true,
      },
    });

    const resolvedSettings = settings ?? defaultDatabaseSettings;
    return NextResponse.json({
      settings: {
        showSubscriptions: !resolvedSettings.privateSubscriptions,
        allowMentions: resolvedSettings.allowMentions,
        activityOnChannel: resolvedSettings.activityOnChannel,
      },
    });
  } catch (error) {
    console.error('Error fetching privacy settings:', error);
    return NextResponse.json({ error: 'Failed to fetch privacy settings' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const userId = await getUserId(request);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const updates = updatePrivacySettingsSchema.parse(await request.json());
    const databaseUpdates = {
      ...(typeof updates.showSubscriptions === 'boolean' && {
        privateSubscriptions: !updates.showSubscriptions,
      }),
      ...(typeof updates.allowMentions === 'boolean' && { allowMentions: updates.allowMentions }),
      ...(typeof updates.activityOnChannel === 'boolean' && { activityOnChannel: updates.activityOnChannel }),
    };
    const settings = await prisma.userPrivacySetting.upsert({
      where: { userId },
      update: databaseUpdates,
      create: {
        userId,
        ...defaultDatabaseSettings,
        ...databaseUpdates,
      },
      select: {
        privateSubscriptions: true,
        allowMentions: true,
        activityOnChannel: true,
      },
    });

    return NextResponse.json({
      settings: {
        showSubscriptions: !settings.privateSubscriptions,
        allowMentions: settings.allowMentions,
        activityOnChannel: settings.activityOnChannel,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Invalid privacy settings', issues: error.issues }, { status: 400 });
    }

    console.error('Error updating privacy settings:', error);
    return NextResponse.json({ error: 'Failed to update privacy settings' }, { status: 500 });
  }
}
