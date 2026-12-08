/**
 * PATCH /api/ads-manager/campaigns/:id
 * Edits a campaign's first ad-set/ad chain via the wizard payload. Owner-only.
 */
import { serverWriteAdCampaign } from '@/hooks/serverWriteAdCampaign';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> | { id: string } },
) {
  const resolved = await Promise.resolve(params);
  const campaignId = parseInt(resolved.id, 10);
  const formData = await request.formData();
  return serverWriteAdCampaign({ formData, type: 'edit', campaignId });
}
