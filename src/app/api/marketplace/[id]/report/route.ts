/**
 * POST /api/marketplace/:id/report
 * - Reports a listing into the shared moderation queue as a MARKETPLACE_LISTING target.
 *
 * JSON body: { reason: ReportReason, description?: string }
 *
 * Wraps the generic `/api/report` behaviour with the two checks that matter here:
 * the listing has to exist, and you cannot report your own.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { RateLimitAction } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { marketplaceReportSchema } from '@/lib/validations/marketplace';
import { findOrCreateOpenCase } from '@/lib/moderation/reportCases';

export const POST = withRateLimit(
  async (request: Request, context: unknown) => {
    const { params: paramsPromise } = context as { params: Promise<{ id: string }> };
    const params = await paramsPromise;
    const [user] = await getServerUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const listingId = parseInt(params.id, 10);
    if (Number.isNaN(listingId)) return NextResponse.json({ error: 'Invalid listing.' }, { status: 400 });

    try {
      const { reason, description } = marketplaceReportSchema.parse(await request.json());

      const listing = await prisma.marketplaceListing.findUnique({
        where: { id: listingId },
        select: { sellerId: true },
      });
      if (!listing) return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
      if (listing.sellerId === user.id) {
        return NextResponse.json({ error: 'You cannot report your own listing.' }, { status: 400 });
      }

      const existing = await prisma.report.findFirst({
        where: { targetType: 'MARKETPLACE_LISTING', targetId: String(listingId), reporterId: user.id },
        select: { id: true },
      });
      if (existing) {
        return NextResponse.json({ error: 'You have already reported this listing.' }, { status: 409 });
      }

      await prisma.report.create({
        data: {
          targetType: 'MARKETPLACE_LISTING',
          targetId: String(listingId),
          reason,
          description,
          reporterId: user.id,
        },
      });

      // Group into the listing's open case so it appears in the admin queue (best-effort).
      try {
        await findOrCreateOpenCase('MARKETPLACE_LISTING', String(listingId));
      } catch (error) {
        console.error('[POST /api/marketplace/:id/report] Failed to attach report to a moderation case', error);
      }

      return NextResponse.json({ success: true }, { status: 201 });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return NextResponse.json({ error: error.issues[0].message }, { status: 422 });
      }
      console.error('[POST /api/marketplace/:id/report]', error);
      return NextResponse.json({ error: 'Failed to submit report.' }, { status: 500 });
    }
  },
  {
    action: RateLimitAction.REPORT,
    requireUser: false,
  },
);
