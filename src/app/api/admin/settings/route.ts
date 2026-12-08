import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { withDefaultFeatureFlags } from '@/lib/featureFlagKeys';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'settings.view');
  if (errorResponse) return errorResponse;

  try {
    const [settings, featureFlags, changeLogs] = await Promise.all([
      prisma.platformSetting.findMany({ orderBy: { key: 'asc' } }),
      prisma.featureFlag.findMany({ orderBy: { key: 'asc' } }),
      prisma.settingChangeLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    // Defaults for settings with no stored row yet. Merged per key, so saving one setting
    // doesn't hide the rest (it used to fall back only when the whole table was empty).
    const defaultSettings = [
      { key: 'MAX_VIDEO_UPLOAD_MB', value: '500', category: 'MEDIA', description: 'Maximum video file size limit in MB' },
      { key: 'MAX_VIDEO_DURATION_SEC', value: '600', category: 'MEDIA', description: 'Maximum allowed video duration in seconds' },
      { key: 'REGISTRATION_OPEN', value: 'true', category: 'REGISTRATION', description: 'Allow new user registrations' },
      { key: 'DEFAULT_COMMENT_MODERATION', value: 'AUTO_BLUR', category: 'MODERATION', description: 'Default comment control policy' },
    ];

    return NextResponse.json({
      settings: [
        ...settings,
        ...defaultSettings.filter((d) => !settings.some((s) => s.key === d.key)),
      ].sort((a, b) => a.key.localeCompare(b.key)),
      featureFlags: withDefaultFeatureFlags(featureFlags),
      changeLogs,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch platform settings', details: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'settings.manage');
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { key, value, category, reason } = body;

    if (!key || value === undefined || !reason) {
      return NextResponse.json({ error: 'key, value, and reason are required (SET-004)' }, { status: 400 });
    }

    const existingSetting = await prisma.platformSetting.findUnique({ where: { key } });
    const previousValue = existingSetting?.value || null;

    const updatedSetting = await prisma.platformSetting.upsert({
      where: { key },
      create: {
        key,
        value: String(value),
        category: category || 'GENERAL',
        updatedBy: auth!.admin.id,
      },
      update: {
        value: String(value),
        category: category || existingSetting?.category || 'GENERAL',
        updatedBy: auth!.admin.id,
      },
    });

    // Record change log (SET-004)
    await prisma.settingChangeLog.create({
      data: {
        settingKey: key,
        previousValue,
        newValue: String(value),
        adminId: auth!.admin.id,
        reason,
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: 'UPDATE_PLATFORM_SETTING',
      targetType: 'PLATFORM_SETTING',
      targetId: key,
      reason,
      previousState: { value: previousValue },
      newState: { value: updatedSetting.value },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ success: true, setting: updatedSetting });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to update platform setting', details: error.message }, { status: 500 });
  }
}
