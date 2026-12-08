/**
 * POST /api/ads-manager/campaigns
 * - Allows an authenticated user to create a draft ad campaign (campaign -> ad set ->
 *   targeting -> ad -> creative, all in one request).
 */
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { serverWriteAdCampaign } from '@/hooks/serverWriteAdCampaign';
import { RateLimitAction } from '@prisma/client';

export const POST = withRateLimit(
  async (request: Request) => {
    const formData = await request.formData();
    return serverWriteAdCampaign({ formData, type: 'create' });
  },
  {
    action: RateLimitAction.AD_CAMPAIGN,
    requireUser: true,
  },
);
