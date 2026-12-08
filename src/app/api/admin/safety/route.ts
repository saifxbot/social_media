import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { clearBlockedWordsCache } from '@/lib/contentModeration';
import { RateLimitAction } from '@prisma/client';

const SAFETY_SETTING_KEYS = [
  'SPAM_SENSITIVITY',
  'AUTO_HIDE_ON_REPORTS',
  'AUTO_HIDE_REPORTS_THRESHOLD',
  'AUTO_BAN_ON_VIOLATIONS',
  'AUTO_BAN_VIOLATIONS_THRESHOLD',
] as const;

const RATE_ACTIONS = [RateLimitAction.COMMENT, RateLimitAction.POST] as const;

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminPermission(req, 'settings.view');
  if (errorResponse) return errorResponse;

  const [words, rateRules, settings] = await Promise.all([
    prisma.blockedWord.findMany({ where: { isGlobal: true }, orderBy: { word: 'asc' } }),
    prisma.rateLimitRule.findMany({ where: { action: { in: [...RATE_ACTIONS] } } }),
    prisma.platformSetting.findMany({ where: { key: { in: [...SAFETY_SETTING_KEYS] } } }),
  ]);

  const settingMap = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  const rateMap = Object.fromEntries(rateRules.map((r) => [r.action, r]));

  return NextResponse.json({
    blockedWords: words.map((w) => w.word),
    spamSensitivity: Number(settingMap.SPAM_SENSITIVITY ?? 70),
    rateLimitComments: rateMap.COMMENT?.limit ?? 10,
    rateLimitPosts: rateMap.POST?.limit ?? 5,
    rateWindowSec: rateMap.COMMENT?.windowSec ?? rateMap.POST?.windowSec ?? 3600,
    autoHideOnReports: settingMap.AUTO_HIDE_ON_REPORTS !== 'false',
    autoHideReportsThreshold: Number(settingMap.AUTO_HIDE_REPORTS_THRESHOLD ?? 10),
    autoBanOnViolations: settingMap.AUTO_BAN_ON_VIOLATIONS === 'true',
    autoBanViolationsThreshold: Number(settingMap.AUTO_BAN_VIOLATIONS_THRESHOLD ?? 5),
  });
}

export async function PUT(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'settings.manage');
  if (errorResponse) return errorResponse;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });

  const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : 'Safety settings update';
  const words: string[] = Array.isArray(body.blockedWords)
    ? [
        ...new Set(
          body.blockedWords
            .map((w: unknown) => String(w).trim().toLowerCase())
            .filter((w: string) => w.length > 0 && w.length <= 64),
        ),
      ]
    : [];

  const spamSensitivity = Math.min(100, Math.max(0, Number(body.spamSensitivity) || 70));
  const rateLimitComments = Math.min(50, Math.max(1, Number(body.rateLimitComments) || 10));
  const rateLimitPosts = Math.min(20, Math.max(1, Number(body.rateLimitPosts) || 5));
  const windowSec = 3600;
  const autoHideOnReports = Boolean(body.autoHideOnReports);
  const autoHideReportsThreshold = Math.min(100, Math.max(1, Number(body.autoHideReportsThreshold) || 10));
  const autoBanOnViolations = Boolean(body.autoBanOnViolations);
  const autoBanViolationsThreshold = Math.min(50, Math.max(1, Number(body.autoBanViolationsThreshold) || 5));

  await prisma.$transaction(async (tx) => {
    await tx.blockedWord.deleteMany({ where: { isGlobal: true } });
    if (words.length) {
      await tx.blockedWord.createMany({
        data: words.map((word) => ({ word, isGlobal: true })),
        skipDuplicates: true,
      });
    }

    await tx.rateLimitRule.upsert({
      where: { action: RateLimitAction.COMMENT },
      create: { action: RateLimitAction.COMMENT, limit: rateLimitComments, windowSec },
      update: { limit: rateLimitComments, windowSec },
    });
    await tx.rateLimitRule.upsert({
      where: { action: RateLimitAction.POST },
      create: { action: RateLimitAction.POST, limit: rateLimitPosts, windowSec },
      update: { limit: rateLimitPosts, windowSec },
    });

    const settingWrites: Array<{ key: string; value: string }> = [
      { key: 'SPAM_SENSITIVITY', value: String(spamSensitivity) },
      { key: 'AUTO_HIDE_ON_REPORTS', value: String(autoHideOnReports) },
      { key: 'AUTO_HIDE_REPORTS_THRESHOLD', value: String(autoHideReportsThreshold) },
      { key: 'AUTO_BAN_ON_VIOLATIONS', value: String(autoBanOnViolations) },
      { key: 'AUTO_BAN_VIOLATIONS_THRESHOLD', value: String(autoBanViolationsThreshold) },
    ];

    for (const s of settingWrites) {
      await tx.platformSetting.upsert({
        where: { key: s.key },
        create: {
          key: s.key,
          value: s.value,
          category: 'MODERATION',
          description: s.key,
          updatedBy: auth!.admin.id,
        },
        update: { value: s.value, updatedBy: auth!.admin.id },
      });
      await tx.settingChangeLog.create({
        data: {
          settingKey: s.key,
          previousValue: null,
          newValue: s.value,
          adminId: auth!.admin.id,
          reason,
        },
      });
    }
  });

  clearBlockedWordsCache();

  await createAuditEntry({
    adminId: auth!.admin.id,
    action: 'UPDATE_SAFETY_SETTINGS',
    targetType: 'PLATFORM_SETTING',
    targetId: 'SAFETY',
    reason,
    newState: {
      blockedWordCount: words.length,
      spamSensitivity,
      rateLimitComments,
      rateLimitPosts,
      autoHideOnReports,
      autoBanOnViolations,
    },
    ipAddress: req.headers.get('x-forwarded-for') || null,
    userAgent: req.headers.get('user-agent') || null,
  });

  return NextResponse.json({ success: true });
}
