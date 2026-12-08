/**
 * POST /api/marketplace
 * - Allows an authenticated user to create a marketplace listing.
 */
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { serverWriteMarketplaceListing } from '@/hooks/serverWriteMarketplaceListing';
import { RateLimitAction } from '@prisma/client';

export const POST = withRateLimit(
  async (request: Request) => {
    const formData = await request.formData();
    return serverWriteMarketplaceListing({ formData, type: 'create' });
  },
  {
    action: RateLimitAction.MARKETPLACE_LISTING,
    requireUser: false,
  },
);
