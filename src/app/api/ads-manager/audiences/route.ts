import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import {
  createCustomAudience,
  estimateAudienceSize,
  getCustomAudienceForAdvertiser,
  listCustomAudiences,
} from '@/lib/ads/audiences';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['REMARKETING_CLICKERS', 'REMARKETING_VIEWERS', 'LOOKALIKE']),
  sourceCampaignId: z.number().int().positive().optional().nullable(),
  seedAudienceId: z.string().min(1).optional().nullable(),
});

/** GET /api/ads-manager/audiences — the advertiser account's shared audience list. */
export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const access = await getAdvertiserAccess(user.id);
  if (!access) return NextResponse.json({ audiences: [] });

  const audiences = await listCustomAudiences(access.ownerUserId);
  return NextResponse.json({ audiences });
}

/** POST /api/ads-manager/audiences — OWNER/EDITOR only. */
export async function POST(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const access = await getAdvertiserAccess(user.id);
  if (!access || !['OWNER', 'EDITOR'].includes(access.role)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const body = createSchema.parse(await request.json());
    if (
      (body.type === 'REMARKETING_CLICKERS' || body.type === 'REMARKETING_VIEWERS') &&
      !body.sourceCampaignId
    ) {
      return NextResponse.json({ error: 'sourceCampaignId required for remarketing.' }, { status: 400 });
    }
    if (body.sourceCampaignId) {
      const owned = await prisma.adCampaign.findFirst({
        where: { id: body.sourceCampaignId, advertiserId: access.ownerUserId },
        select: { id: true },
      });
      if (!owned) return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
    }
    const audience = await createCustomAudience({
      advertiserId: access.ownerUserId,
      name: body.name,
      type: body.type,
      sourceCampaignId: body.sourceCampaignId,
      seedAudienceId: body.seedAudienceId,
    });
    return NextResponse.json({ audience }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Invalid body' }, { status: 422 });
    }
    console.error('[POST /api/ads-manager/audiences]', error);
    return NextResponse.json({ error: 'Failed to create audience.' }, { status: 500 });
  }
}

/** PATCH /api/ads-manager/audiences?id= — refresh size estimate */
export async function PATCH(request: NextRequest) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const access = await getAdvertiserAccess(user.id);
  if (!access) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  const audience = await getCustomAudienceForAdvertiser(id, access.ownerUserId);
  if (!audience) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const size = await estimateAudienceSize(id);
  return NextResponse.json({ id, sizeEstimate: size });
}
