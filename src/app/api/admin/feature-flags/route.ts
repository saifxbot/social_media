import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { invalidateFeatureFlagCache } from '@/lib/featureFlags';
import { FEATURE_FLAG_DEFAULTS, withDefaultFeatureFlags } from '@/lib/featureFlagKeys';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'feature_flags.manage');
  if (errorResponse) return errorResponse;

  try {
    const flags = await prisma.featureFlag.findMany({
      orderBy: { key: 'asc' },
    });

    const featureFlags = withDefaultFeatureFlags(flags);

    return NextResponse.json({ featureFlags });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch feature flags', details: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'feature_flags.manage');
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { key, isEnabled, description, rules, reason } = body;

    if (!key || isEnabled === undefined || !reason) {
      return NextResponse.json({ error: 'key, isEnabled, and reason are required (SET-004)' }, { status: 400 });
    }

    const existingFlag = await prisma.featureFlag.findUnique({ where: { key } });
    const previousState = existingFlag ? { isEnabled: existingFlag.isEnabled, rules: existingFlag.rules } : null;

    const updatedFlag = await prisma.featureFlag.upsert({
      where: { key },
      create: {
        key,
        isEnabled: Boolean(isEnabled),
        description:
          description || FEATURE_FLAG_DEFAULTS[key as keyof typeof FEATURE_FLAG_DEFAULTS]?.description || null,
        rules: rules ? JSON.stringify(rules) : null,
        updatedBy: auth!.admin.id,
      },
      update: {
        isEnabled: Boolean(isEnabled),
        description: description || existingFlag?.description || null,
        rules: rules ? JSON.stringify(rules) : existingFlag?.rules || null,
        updatedBy: auth!.admin.id,
      },
    });

    // Record setting change log
    await prisma.settingChangeLog.create({
      data: {
        settingKey: `FEATURE_FLAG:${key}`,
        previousValue: previousState ? JSON.stringify(previousState) : null,
        newValue: JSON.stringify({ isEnabled: updatedFlag.isEnabled, rules: updatedFlag.rules }),
        adminId: auth!.admin.id,
        reason,
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: 'UPDATE_FEATURE_FLAG',
      targetType: 'FEATURE_FLAG',
      targetId: key,
      reason,
      previousState,
      newState: { isEnabled: updatedFlag.isEnabled, rules: updatedFlag.rules },
      ipAddress,
      userAgent,
    });

    // Main app reads flags through a short Redis cache; clear it so the toggle applies now.
    await invalidateFeatureFlagCache(key);

    return NextResponse.json({ success: true, featureFlag: updatedFlag });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to update feature flag', details: error.message }, { status: 500 });
  }
}
