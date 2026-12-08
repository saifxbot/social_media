import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getServerUser } from '@/lib/getServerUser';
import { recordAdConversion } from '@/lib/ads/conversions';

export const dynamic = 'force-dynamic';

// This endpoint is called by the conversion pixel embedded on arbitrary third-party
// advertiser sites — there's no fixed origin to allowlist, so it's authenticated by
// pixelKey/clickToken rather than by trusted origin. A JSON POST from another origin
// is a non-simple CORS request, so both the preflight and the actual response need
// Access-Control-Allow-Origin or the browser blocks it before it ever reaches here.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

const bodySchema = z.object({
  eventType: z.enum(['LEAD', 'SIGNUP', 'PURCHASE', 'ADD_TO_CART', 'CUSTOM']).default('CUSTOM'),
  eventName: z.string().max(100).optional().nullable(),
  value: z.number().nonnegative().optional().nullable(),
  currency: z.string().max(10).optional().nullable(),
  clickToken: z.string().min(8).max(64).optional().nullable(),
  impressionId: z.number().int().positive().optional().nullable(),
  pixelKey: z.string().min(6).max(80).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

/**
 * POST /api/ads/conversions
 * Server-side conversion API (pixel equivalent). Attribute via amanah_click token.
 */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  // Allow unauthenticated pixel posts when clickToken/pixelKey present.
  try {
    const body = bodySchema.parse(await request.json());
    const conversion = await recordAdConversion({
      ...body,
      userId: user?.id ?? null,
    });
    return NextResponse.json(
      { success: true, id: conversion.id, campaignId: conversion.campaignId },
      { headers: CORS_HEADERS },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? 'Invalid body' },
        { status: 422, headers: CORS_HEADERS },
      );
    }
    console.error('[POST /api/ads/conversions]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to record conversion.' },
      { status: 400, headers: CORS_HEADERS },
    );
  }
}
