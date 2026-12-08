'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Stepper } from '@/components/shared/ui/stepper';
import { AmanahButton, AmanahCard, AmanahTypography } from '@/components/shared/amanah';
import { useCampaignMutations } from '@/features/ads-manager/hooks';
import { GetAdCampaign } from '@/types/definitions';
import {
  CAMPAIGN_WIZARD_STEPS,
  CampaignFormValues,
  defaultCampaignFormValues,
  isProhibitedAdContentCategory,
} from '@/components/ads-manager/campaignForm';
import { ObjectiveStep } from '@/components/ads-manager/steps/ObjectiveStep';
import { BudgetScheduleStep } from '@/components/ads-manager/steps/BudgetScheduleStep';
import { AudienceStep } from '@/components/ads-manager/steps/AudienceStep';
import { CreativeStep } from '@/components/ads-manager/steps/CreativeStep';
import { ReviewStep } from '@/components/ads-manager/steps/ReviewStep';
import { useTranslations } from 'next-intl';

function campaignToFormValues(campaign: GetAdCampaign): CampaignFormValues {
  return {
    name: campaign.name,
    objective: campaign.objective,
    contentCategory: campaign.contentCategory ?? 'GENERAL',
    adSetName: campaign.adSet?.name ?? '',
    dailyBudget: campaign.adSet?.dailyBudget ?? 0,
    lifetimeBudget: campaign.budget ?? 0,
    currency: campaign.adSet?.currency ?? 'USD',
    bidAmount: campaign.adSet?.bidAmount ?? 1,
    pacingType: campaign.adSet?.pacingType ?? 'STANDARD',
    daypartHours: campaign.adSet?.daypartHours ?? [],
    startDate: campaign.adSet?.startDate ? new Date(campaign.adSet.startDate).toISOString().slice(0, 10) : '',
    endDate: campaign.adSet?.endDate ? new Date(campaign.adSet.endDate).toISOString().slice(0, 10) : '',
    ageMin: campaign.adSet?.targeting?.ageMin ?? 18,
    ageMax: campaign.adSet?.targeting?.ageMax ?? 65,
    genders: campaign.adSet?.targeting?.genders ?? [],
    locations: campaign.adSet?.targeting?.locations ?? [],
    interests: campaign.adSet?.targeting?.interests ?? [],
    audienceIds: campaign.adSet?.targeting?.audienceIds ?? [],
    adName: campaign.ad?.name ?? '',
    // The wizard only ever writes IMAGE_BANNER/VIDEO_AD (see AD_CREATIVE_TYPE_OPTIONS);
    // fall back to image for the NATIVE_AD/TEXT_AD types nothing here creates yet.
    creativeType: campaign.ad?.creativeType === 'VIDEO_AD' ? 'VIDEO_AD' : 'IMAGE_BANNER',
    headline: campaign.ad?.headline ?? '',
    description: campaign.ad?.description ?? '',
    ctaText: campaign.ad?.ctaText ?? '',
    ctaUrl: campaign.ad?.ctaUrl ?? '',
    mediaUrl: campaign.ad?.mediaUrl ?? '',
    mediaFile: null,
  };
}

/** True once every field required to move past this step is filled in. */
function isStepValid(stepKey: (typeof CAMPAIGN_WIZARD_STEPS)[number]['key'], values: CampaignFormValues): boolean {
  switch (stepKey) {
    case 'objective':
      return values.name.trim().length > 0 && !isProhibitedAdContentCategory(values.contentCategory);
    case 'budget':
      return values.adSetName.trim().length > 0 && values.dailyBudget > 0 && values.startDate.length > 0;
    case 'targeting':
      return values.ageMin <= values.ageMax;
    case 'creative':
      return (
        values.adName.trim().length > 0 &&
        values.headline.trim().length > 0 &&
        values.ctaText.trim().length > 0 &&
        values.ctaUrl.trim().length > 0 &&
        values.mediaUrl.length > 0
      );
    case 'review':
      return true;
    default:
      return true;
  }
}

export function CampaignWizard({ campaign }: { campaign?: GetAdCampaign }) {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [values, setValues] = useState<CampaignFormValues>(
    campaign ? campaignToFormValues(campaign) : defaultCampaignFormValues,
  );

  // Lock wizard currency to the advertiser wallet (server also enforces this on save).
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
        // keep existing form currency; server still overwrites on submit
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [campaign?.id]);

  const { createCampaignMutation, updateCampaignMutation } = useCampaignMutations({
    onSuccess: (campaign) => router.push(`/ads-manager/campaigns/${campaign.id}`),
  });
  const isPending = createCampaignMutation.isPending || updateCampaignMutation.isPending;

  const currentStep = CAMPAIGN_WIZARD_STEPS[stepIndex];
  const canContinue = isStepValid(currentStep.key, values);
  const isLastStep = stepIndex === CAMPAIGN_WIZARD_STEPS.length - 1;
  const steps = CAMPAIGN_WIZARD_STEPS.map((step) => ({
    key: step.key,
    title: t(step.titleKey),
  }));

  const handleSubmit = () => {
    if (campaign) {
      updateCampaignMutation.mutate({ campaignId: campaign.id, values });
    } else {
      createCampaignMutation.mutate(values);
    }
  };

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="mb-6">
        <AmanahTypography as="h1" variant="heading" className="text-2xl font-bold">
          {campaign ? t('editCampaign') : t('createCampaign')}
        </AmanahTypography>
        <AmanahTypography variant="body" muted className="mt-1">
          {t('wizardSubtitle')}
        </AmanahTypography>
      </div>

      <Stepper steps={steps} currentIndex={stepIndex} onStepClick={setStepIndex} className="mb-8" />

      <AmanahCard variant="outlined" className="rounded-2xl p-6">
        {currentStep.key === 'objective' && <ObjectiveStep values={values} setValues={setValues} />}
        {currentStep.key === 'budget' && <BudgetScheduleStep values={values} setValues={setValues} />}
        {currentStep.key === 'targeting' && <AudienceStep values={values} setValues={setValues} />}
        {currentStep.key === 'creative' && <CreativeStep values={values} setValues={setValues} />}
        {currentStep.key === 'review' && <ReviewStep values={values} />}
      </AmanahCard>

      <div className="mt-6 flex items-center justify-between">
        <AmanahButton
          variant="outline"
          onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
          disabled={stepIndex === 0 || isPending}
          leadingIcon={<ArrowLeft className="h-4 w-4" />}>
          {t('previousStep')}
        </AmanahButton>

        {isLastStep ? (
          <AmanahButton variant="primary" onClick={handleSubmit} loading={isPending}>
            {campaign ? tCommon('saveChanges') : t('saveDraft')}
          </AmanahButton>
        ) : (
          <AmanahButton
            variant="primary"
            onClick={() => setStepIndex((i) => Math.min(CAMPAIGN_WIZARD_STEPS.length - 1, i + 1))}
            disabled={!canContinue}
            trailingIcon={<ArrowRight className="h-4 w-4" />}>
            {t('nextStep')}
          </AmanahButton>
        )}
      </div>
    </div>
  );
}
