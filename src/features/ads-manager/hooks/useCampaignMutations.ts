'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GetAdCampaign } from '@/types/definitions';
import { useToast } from '@/hooks/useToast';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { CampaignFormValues } from '@/components/ads-manager/campaignForm';

function extensionForMime(type: string, fallback: string) {
  const subtype = (type.split('/')[1] || '').toLowerCase();
  if (!subtype) return fallback;
  if (subtype === 'jpeg') return 'jpg';
  if (subtype === 'quicktime') return 'mov';
  return subtype.replace(/[^a-z0-9]/g, '') || fallback;
}

async function appendCreativeFile(formData: FormData, values: CampaignFormValues) {
  if (values.mediaFile instanceof File) {
    formData.append('file', values.mediaFile, values.mediaFile.name || 'creative');
    return;
  }

  if (values.mediaUrl.startsWith('blob:')) {
    const blob = await fetch(values.mediaUrl).then((r) => r.blob());
    const fallback = values.creativeType === 'VIDEO_AD' ? 'mp4' : 'jpg';
    const ext = extensionForMime(blob.type, fallback);
    const type = blob.type || (values.creativeType === 'VIDEO_AD' ? 'video/mp4' : 'image/jpeg');
    formData.append('file', new File([blob], `creative.${ext}`, { type }));
    return;
  }

  if (values.mediaUrl) {
    formData.append('file', values.mediaUrl);
  }
}

async function generateFormData(values: CampaignFormValues): Promise<FormData> {
  const formData = new FormData();
  formData.append('name', values.name);
  formData.append('objective', values.objective);
  formData.append('contentCategory', values.contentCategory);

  formData.append('adSetName', values.adSetName);
  formData.append('dailyBudget', String(values.dailyBudget));
  formData.append('lifetimeBudget', String(values.lifetimeBudget ?? 0));
  formData.append('currency', values.currency);
  formData.append('bidAmount', String(values.bidAmount ?? 1));
  formData.append('pacingType', values.pacingType ?? 'STANDARD');
  formData.append('daypartHours', JSON.stringify(values.daypartHours ?? []));
  formData.append('startDate', values.startDate);
  formData.append('endDate', values.endDate);

  formData.append('ageMin', String(values.ageMin));
  formData.append('ageMax', String(values.ageMax));
  formData.append('genders', JSON.stringify(values.genders));
  formData.append('locations', JSON.stringify(values.locations));
  formData.append('interests', JSON.stringify(values.interests));
  formData.append('audienceIds', JSON.stringify(values.audienceIds ?? []));

  formData.append('adName', values.adName);
  formData.append('creativeType', values.creativeType);
  formData.append('headline', values.headline);
  if (values.description) formData.append('description', values.description);
  formData.append('ctaText', values.ctaText);
  formData.append('ctaUrl', values.ctaUrl);

  await appendCreativeFile(formData, values);

  return formData;
}

async function readErrorMessage(res: Response, fallback: string) {
  try {
    const json = await res.json();
    if (typeof json?.error === 'string') return json.error;
    if (typeof json?.error?.message === 'string') return json.error.message;
    if (typeof json?.detail === 'string') return json.detail;
    return res.statusText || fallback;
  } catch {
    return res.statusText || fallback;
  }
}

export function useCampaignMutations({ onSuccess }: { onSuccess?: (campaign: GetAdCampaign) => void } = {}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { notifyError } = useErrorNotifier();

  const invalidateLists = () => {
    qc.invalidateQueries({ queryKey: ['ads-manager', 'campaigns'] });
  };

  const createCampaignMutation = useMutation({
    mutationFn: async (values: CampaignFormValues) => {
      const res = await fetch('/api/ads-manager/campaigns', { method: 'POST', body: await generateFormData(values) });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'Failed to create campaign.'));
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      qc.setQueryData(['ads-manager', 'campaigns', campaign.id], campaign);
      invalidateLists();
      showToast({ title: 'Campaign submitted for review', type: 'success' });
      onSuccess?.(campaign);
    },
    onError: (err) => notifyError(err, 'Error Creating Campaign'),
  });

  const updateCampaignMutation = useMutation({
    mutationFn: async ({ campaignId, values }: { campaignId: number; values: CampaignFormValues }) => {
      const res = await fetch(`/api/ads-manager/campaigns/${campaignId}`, {
        method: 'PATCH',
        body: await generateFormData(values),
      });
      if (!res.ok) throw new Error(await readErrorMessage(res, 'Failed to update campaign.'));
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      qc.setQueryData(['ads-manager', 'campaigns', campaign.id], campaign);
      invalidateLists();
      showToast({ title: 'Campaign updated — review refreshed', type: 'success' });
      onSuccess?.(campaign);
    },
    onError: (err) => notifyError(err, 'Error Updating Campaign'),
  });

  return { createCampaignMutation, updateCampaignMutation };
}
