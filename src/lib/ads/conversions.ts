import { createHash, randomBytes } from 'crypto';
import prisma from '@/lib/prisma/prisma';
import type { AdConversionEventType } from '@prisma/client';
import { THRESHOLDS } from '@/lib/analytics-events';

export function createClickToken() {
  return randomBytes(16).toString('hex');
}

export function createPixelPublicKey() {
  return `px_${randomBytes(12).toString('hex')}`;
}

/** Append amanah_click query param for attribution without breaking existing URLs. */
export function appendClickTokenToUrl(url: string, clickToken: string) {
  try {
    const u = new URL(url);
    u.searchParams.set('amanah_click', clickToken);
    return u.toString();
  } catch {
    const join = url.includes('?') ? '&' : '?';
    return `${url}${join}amanah_click=${encodeURIComponent(clickToken)}`;
  }
}

export async function ensureAdvertiserPixel(advertiserId: string, name = 'Default pixel') {
  const existing = await prisma.adPixel.findFirst({
    where: { advertiserId },
    orderBy: { createdAt: 'asc' },
  });
  if (existing) return existing;
  return prisma.adPixel.create({
    data: {
      advertiserId,
      name,
      publicKey: createPixelPublicKey(),
    },
  });
}

type RecordConversionInput = {
  eventType: AdConversionEventType;
  eventName?: string | null;
  value?: number | null;
  currency?: string | null;
  clickToken?: string | null;
  impressionId?: number | null;
  pixelKey?: string | null;
  userId?: string | null;
  metadata?: Record<string, unknown> | null;
};

/**
 * Attributes a conversion to the most recent matching click/impression when possible.
 */
export async function recordAdConversion(input: RecordConversionInput) {
  // Enforced up front, regardless of whether attribution below succeeds — proves the
  // caller was actually issued a real Amanah pixel rather than a made-up key.
  if (input.pixelKey) {
    const pixel = await prisma.adPixel.findUnique({ where: { publicKey: input.pixelKey } });
    if (!pixel) throw new Error('Invalid pixel key');
  }

  let impression =
    input.clickToken
      ? await prisma.adImpression.findFirst({ where: { clickToken: input.clickToken } })
      : input.impressionId
        ? await prisma.adImpression.findUnique({ where: { id: input.impressionId } })
        : null;

  // Click attribution window — a token from a click far enough in the past shouldn't
  // still attribute a conversion (matches "last-click" being a recency-bounded model).
  if (impression) {
    const clickedOrImpressedAt = impression.clickedAt ?? impression.impressedAt;
    const windowMs = THRESHOLDS.AD_CLICK_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000;
    if (Date.now() - clickedOrImpressedAt.getTime() > windowMs) {
      impression = null;
    }
  }

  // Fallback: recent clicked impression for this user.
  if (!impression && input.userId) {
    impression = await prisma.adImpression.findFirst({
      where: {
        userId: input.userId,
        clicked: true,
        impressedAt: { gte: new Date(Date.now() - THRESHOLDS.AD_VIEW_ATTRIBUTION_DAYS * 24 * 60 * 60 * 1000) },
      },
      orderBy: { clickedAt: 'desc' },
    });
  }

  const campaignId = impression?.campaignId;
  if (!campaignId || !impression) {
    throw new Error('Unable to attribute conversion — missing click token or recent click.');
  }

  const conversion = await prisma.adConversion.create({
    data: {
      campaignId,
      creativeId: impression.creativeId,
      impressionId: impression.id,
      userId: input.userId ?? impression.userId,
      eventType: input.eventType,
      eventName: input.eventName ?? null,
      value: input.value ?? null,
      currency: input.currency ?? null,
      pixelKey: input.pixelKey ?? null,
      ...(input.metadata ? { metadata: input.metadata } : {}),
    },
  });

  await prisma.$transaction([
    prisma.adImpression.update({
      where: { id: impression.id },
      data: { converted: true, convertedAt: new Date() },
    }),
    prisma.adCampaign.update({
      where: { id: campaignId },
      data: { conversions: { increment: 1 } },
    }),
    prisma.adCreative.update({
      where: { id: impression.creativeId },
      data: { conversions: { increment: 1 } },
    }),
  ]);

  return conversion;
}

export function hashIp(ip: string) {
  return createHash('sha256').update(ip).digest('hex');
}
