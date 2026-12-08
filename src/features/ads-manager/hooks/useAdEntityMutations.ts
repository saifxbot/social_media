'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GetAdCampaign } from '@/types/definitions';
import { useToast } from '@/hooks/useToast';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { CampaignFormValues } from '@/components/ads-manager/campaignForm';

type AdSetFormValues = Pick<
  CampaignFormValues,
  | 'adSetName'
  | 'dailyBudget'
  | 'currency'
  | 'bidAmount'
  | 'pacingType'
  | 'daypartHours'
  | 'startDate'
  | 'endDate'
  | 'ageMin'
  | 'ageMax'
  | 'genders'
  | 'locations'
  | 'interests'
  | 'audienceIds'
>;

type AdFormValues = Pick<
  CampaignFormValues,
  'adName' | 'creativeType' | 'headline' | 'description' | 'ctaText' | 'ctaUrl' | 'mediaUrl' | 'mediaFile'
>;

function extensionForMime(type: string, fallback: string) {
  const subtype = (type.split('/')[1] || '').toLowerCase();
  if (!subtype) return fallback;
  if (subtype === 'jpeg') return 'jpg';
  if (subtype === 'quicktime') return 'mov';
  return subtype.replace(/[^a-z0-9]/g, '') || fallback;
}

function appendAdSetFields(formData: FormData, values: AdSetFormValues) {
  formData.append('name', values.adSetName);
  formData.append('dailyBudget', String(values.dailyBudget));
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
}

async function appendAdFields(formData: FormData, values: AdFormValues) {
  formData.append('name', values.adName);
  formData.append('creativeType', values.creativeType);
  formData.append('headline', values.headline);
  if (values.description) formData.append('description', values.description);
  formData.append('ctaText', values.ctaText);
  formData.append('ctaUrl', values.ctaUrl);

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

export function useAdSetMutations(campaignId: number) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { notifyError } = useErrorNotifier();

  const invalidate = (campaign: GetAdCampaign) => {
    qc.setQueryData(['ads-manager', 'campaigns', campaign.id], campaign);
    qc.invalidateQueries({ queryKey: ['ads-manager', 'campaigns'] });
  };

  const createAdSetMutation = useMutation({
    mutationFn: async (values: AdSetFormValues) => {
      const formData = new FormData();
      appendAdSetFields(formData, values);
      const res = await fetch(`/api/ads-manager/campaigns/${campaignId}/ad-sets`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to create ad set.');
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      invalidate(campaign);
      showToast({ title: 'Ad set submitted for review', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Creating Ad Set'),
  });

  const updateAdSetMutation = useMutation({
    mutationFn: async ({ adSetId, values }: { adSetId: string; values: AdSetFormValues }) => {
      const formData = new FormData();
      appendAdSetFields(formData, values);
      const res = await fetch(`/api/ads-manager/ad-sets/${adSetId}`, { method: 'PATCH', body: formData });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to update ad set.');
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      invalidate(campaign);
      showToast({ title: 'Ad set updated — sent for review', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Updating Ad Set'),
  });

  const deleteAdSetMutation = useMutation({
    mutationFn: async (adSetId: string) => {
      const res = await fetch(`/api/ads-manager/ad-sets/${adSetId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete ad set.');
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      invalidate(campaign);
      showToast({ title: 'Ad set deleted', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Deleting Ad Set'),
  });

  return { createAdSetMutation, updateAdSetMutation, deleteAdSetMutation };
}

export function useAdMutations(adSetId: string) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { notifyError } = useErrorNotifier();

  const invalidate = (campaign: GetAdCampaign) => {
    qc.setQueryData(['ads-manager', 'campaigns', campaign.id], campaign);
    qc.invalidateQueries({ queryKey: ['ads-manager', 'campaigns'] });
  };

  const createAdMutation = useMutation({
    mutationFn: async (values: AdFormValues) => {
      const formData = new FormData();
      await appendAdFields(formData, values);
      const res = await fetch(`/api/ads-manager/ad-sets/${adSetId}/ads`, { method: 'POST', body: formData });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to create ad.');
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      invalidate(campaign);
      showToast({ title: 'Ad submitted for review', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Creating Ad'),
  });

  const updateAdMutation = useMutation({
    mutationFn: async ({ adId, values }: { adId: string; values: AdFormValues }) => {
      const formData = new FormData();
      await appendAdFields(formData, values);
      const res = await fetch(`/api/ads-manager/ads/${adId}`, { method: 'PATCH', body: formData });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Failed to update ad.');
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      invalidate(campaign);
      showToast({ title: 'Ad updated — sent for review', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Updating Ad'),
  });

  const deleteAdMutation = useMutation({
    mutationFn: async (adId: string) => {
      const res = await fetch(`/api/ads-manager/ads/${adId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete ad.');
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign) => {
      invalidate(campaign);
      showToast({ title: 'Ad deleted', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Deleting Ad'),
  });

  return { createAdMutation, updateAdMutation, deleteAdMutation };
}
