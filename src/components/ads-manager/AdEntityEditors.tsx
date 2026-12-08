'use client';

import { useEffect, useMemo, useState } from 'react';
import { BudgetScheduleStep } from '@/components/ads-manager/steps/BudgetScheduleStep';
import { AudienceStep } from '@/components/ads-manager/steps/AudienceStep';
import { CreativeStep } from '@/components/ads-manager/steps/CreativeStep';
import {
  CampaignFormValues,
  defaultCampaignFormValues,
} from '@/components/ads-manager/campaignForm';
import { GetAdCampaign } from '@/types/definitions';
import { useAdSetMutations, useAdMutations } from '@/features/ads-manager/hooks';
import { AmanahButton, AmanahCard, AmanahTypography } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type AdSetFormValues = Pick<
  CampaignFormValues,
  | 'adSetName'
  | 'dailyBudget'
  | 'currency'
  | 'startDate'
  | 'endDate'
  | 'ageMin'
  | 'ageMax'
  | 'genders'
  | 'locations'
  | 'interests'
>;

type AdFormValues = Pick<
  CampaignFormValues,
  'adName' | 'creativeType' | 'headline' | 'description' | 'ctaText' | 'ctaUrl' | 'mediaUrl'
>;

function adSetToForm(adSet?: GetAdCampaign['adSets'][number] | null): CampaignFormValues {
  return {
    ...defaultCampaignFormValues,
    adSetName: adSet?.name ?? '',
    dailyBudget: adSet?.dailyBudget ?? 0,
    currency: adSet?.currency ?? 'USD',
    bidAmount: adSet?.bidAmount ?? 1,
    pacingType: adSet?.pacingType ?? 'STANDARD',
    daypartHours: adSet?.daypartHours ?? [],
    startDate: adSet?.startDate ? new Date(adSet.startDate).toISOString().slice(0, 10) : '',
    endDate: adSet?.endDate ? new Date(adSet.endDate).toISOString().slice(0, 10) : '',
    ageMin: adSet?.targeting?.ageMin ?? 18,
    ageMax: adSet?.targeting?.ageMax ?? 65,
    genders: adSet?.targeting?.genders ?? [],
    locations: adSet?.targeting?.locations ?? [],
    interests: adSet?.targeting?.interests ?? [],
    audienceIds: adSet?.targeting?.audienceIds ?? [],
  };
}

function adToForm(ad?: GetAdCampaign['adSets'][number]['ads'][number] | null): CampaignFormValues {
  return {
    ...defaultCampaignFormValues,
    adName: ad?.name ?? '',
    creativeType: ad?.creativeType === 'VIDEO_AD' ? 'VIDEO_AD' : 'IMAGE_BANNER',
    headline: ad?.headline ?? '',
    description: ad?.description ?? '',
    ctaText: ad?.ctaText ?? '',
    ctaUrl: ad?.ctaUrl ?? '',
    mediaUrl: ad?.mediaUrl ?? '',
    mediaFile: null,
  };
}

export function AdSetEditor({
  campaignId,
  adSet,
  onDone,
}: {
  campaignId: number;
  adSet?: GetAdCampaign['adSets'][number] | null;
  onDone: () => void;
}) {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const [values, setValues] = useState<CampaignFormValues>(() => adSetToForm(adSet));
  const { createAdSetMutation, updateAdSetMutation } = useAdSetMutations(campaignId);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/ads-manager/account');
        if (!res.ok) return;
        const json = await res.json();
        const walletCurrency = (json.account?.currency || json.access?.currency || '').toUpperCase();
        if (!walletCurrency || cancelled) return;
        setValues((v) => (v.currency === walletCurrency ? v : { ...v, currency: walletCurrency }));
      } catch {
        // server enforces wallet currency on save
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adSet?.id]);
  const isPending = createAdSetMutation.isPending || updateAdSetMutation.isPending;
  const canSave =
    values.adSetName.trim().length > 0 && values.dailyBudget > 0 && values.startDate.length > 0 && values.ageMin <= values.ageMax;

  const handleSave = () => {
    const payload: AdSetFormValues = {
      adSetName: values.adSetName,
      dailyBudget: values.dailyBudget,
      currency: values.currency,
      bidAmount: values.bidAmount,
      pacingType: values.pacingType,
      daypartHours: values.daypartHours,
      startDate: values.startDate,
      endDate: values.endDate,
      ageMin: values.ageMin,
      ageMax: values.ageMax,
      genders: values.genders,
      locations: values.locations,
      interests: values.interests,
      audienceIds: values.audienceIds,
    };
    if (adSet) {
      updateAdSetMutation.mutate({ adSetId: adSet.id, values: payload }, { onSuccess: onDone });
    } else {
      createAdSetMutation.mutate(payload, { onSuccess: onDone });
    }
  };

  return (
    <AmanahCard variant="outlined" className="space-y-6 rounded-2xl p-5">
      <div>
        <AmanahTypography as="h3" variant="title" className="text-lg font-semibold">
          {adSet ? t('editAdSet') : t('addAdSet')}
        </AmanahTypography>
        <AmanahTypography variant="body" muted>
          {t('entityReviewNote')}
        </AmanahTypography>
      </div>
      <BudgetScheduleStep values={values} setValues={setValues} />
      <AudienceStep values={values} setValues={setValues} />
      <div className="flex justify-end gap-2">
        <AmanahButton variant="outline" onClick={onDone}>
          {tCommon('cancel')}
        </AmanahButton>
        <AmanahButton variant="primary" disabled={!canSave || isPending} loading={isPending} onClick={handleSave}>
          {adSet ? t('saveSubmitReview') : t('createSubmitReview')}
        </AmanahButton>
      </div>
    </AmanahCard>
  );
}

export function AdEditor({
  adSetId,
  ad,
  onDone,
}: {
  adSetId: string;
  ad?: GetAdCampaign['adSets'][number]['ads'][number] | null;
  onDone: () => void;
}) {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const [values, setValues] = useState<CampaignFormValues>(() => adToForm(ad));
  const { createAdMutation, updateAdMutation } = useAdMutations(adSetId);
  const isPending = createAdMutation.isPending || updateAdMutation.isPending;
  const canSave =
    values.adName.trim().length > 0 &&
    values.headline.trim().length > 0 &&
    values.ctaText.trim().length > 0 &&
    values.ctaUrl.trim().length > 0 &&
    values.mediaUrl.length > 0;

  const handleSave = () => {
    const payload: AdFormValues = {
      adName: values.adName,
      creativeType: values.creativeType,
      headline: values.headline,
      description: values.description,
      ctaText: values.ctaText,
      ctaUrl: values.ctaUrl,
      mediaUrl: values.mediaUrl,
      mediaFile: values.mediaFile ?? null,
    };
    if (ad) {
      updateAdMutation.mutate({ adId: ad.id, values: payload }, { onSuccess: onDone });
    } else {
      createAdMutation.mutate(payload, { onSuccess: onDone });
    }
  };

  return (
    <AmanahCard variant="outlined" className="space-y-6 rounded-2xl p-5">
      <div>
        <AmanahTypography as="h3" variant="title" className="text-lg font-semibold">
          {ad ? t('editAd') : t('addAd')}
        </AmanahTypography>
        <AmanahTypography variant="body" muted>
          {t('creativeReviewNote')}
        </AmanahTypography>
      </div>
      <CreativeStep values={values} setValues={setValues} />
      <div className="flex justify-end gap-2">
        <AmanahButton variant="outline" onClick={onDone}>
          {tCommon('cancel')}
        </AmanahButton>
        <AmanahButton variant="primary" disabled={!canSave || isPending} loading={isPending} onClick={handleSave}>
          {ad ? t('saveSubmitReview') : t('createSubmitReview')}
        </AmanahButton>
      </div>
    </AmanahCard>
  );
}

export function useFocusedEntities(
  campaign: GetAdCampaign | undefined,
  adSetId: string | null,
  adId: string | null,
) {
  return useMemo(() => {
    const adSet = campaign?.adSets?.find((s) => s.id === adSetId) ?? null;
    const ad =
      (adId ? campaign?.adSets?.flatMap((s) => s.ads).find((a) => a.id === adId) : null) ??
      null;
    const adParentSet =
      campaign?.adSets?.find((s) => s.ads.some((a) => a.id === adId)) ?? adSet;
    return { adSet, ad, adParentSet };
  }, [campaign, adSetId, adId]);
}
