'use client';

import { useEffect, useState } from 'react';
import { Users, MapPin, Sparkles, Target } from 'lucide-react';
import { cn } from '@/lib/cn';
import { GENDER_OPTIONS, CampaignFormValues } from '@/components/ads-manager/campaignForm';
import { FieldLabel } from '@/components/ads-manager/FieldLabel';
import { LocationPicker } from '@/components/ads-manager/LocationPicker';
import { InterestPicker } from '@/components/ads-manager/InterestPicker';
import { AmanahChip, AmanahInput } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type AudienceOption = {
  id: string;
  name: string;
  type: string;
  sizeEstimate: number;
  sourceCampaignId: number | null;
};

export function AudienceStep({
  values,
  setValues,
}: {
  values: CampaignFormValues;
  setValues: (updater: (v: CampaignFormValues) => CampaignFormValues) => void;
}) {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const [audiences, setAudiences] = useState<AudienceOption[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void fetch('/api/ads-manager/audiences')
      .then((r) => r.json())
      .then((json) => setAudiences(json.audiences ?? []))
      .catch(() => setAudiences([]));
  }, []);

  const toggleGender = (gender: 'MALE' | 'FEMALE') => {
    setValues((v) => ({
      ...v,
      genders: v.genders.includes(gender) ? v.genders.filter((g) => g !== gender) : [...v.genders, gender],
    }));
  };

  const toggleAudience = (id: string) => {
    setValues((v) => ({
      ...v,
      audienceIds: v.audienceIds.includes(id)
        ? v.audienceIds.filter((a) => a !== id)
        : [...v.audienceIds, id],
    }));
  };

  const createRemarketing = async (type: 'REMARKETING_CLICKERS' | 'REMARKETING_VIEWERS') => {
    const match = window.location.pathname.match(/campaigns\/(\d+)/);
    const sourceCampaignId = match ? Number(match[1]) : null;
    if (!sourceCampaignId) {
      window.alert(t('remarketingNeedCampaign'));
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/ads-manager/audiences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name:
            type === 'REMARKETING_CLICKERS'
              ? t('clickersAudienceName', { id: sourceCampaignId })
              : t('viewersAudienceName', { id: sourceCampaignId }),
          type,
          sourceCampaignId,
        }),
      });
      const json = await res.json();
      if (res.ok && json.audience) {
        setAudiences((prev) => [json.audience, ...prev]);
        setValues((v) => ({ ...v, audienceIds: [...v.audienceIds, json.audience.id] }));
      } else {
        window.alert(json.error || t('failedCreateAudience'));
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <FieldLabel icon={Users}>{t('ageRange')}</FieldLabel>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <AmanahInput
            type="number"
            min={13}
            max={values.ageMax}
            value={values.ageMin}
            onChange={(e) => setValues((v) => ({ ...v, ageMin: Number(e.target.value) }))}
          />
          <span className="whitespace-nowrap text-sm text-muted-foreground">{t('ageTo')}</span>
          <AmanahInput
            type="number"
            min={values.ageMin}
            max={100}
            value={values.ageMax}
            onChange={(e) => setValues((v) => ({ ...v, ageMax: Number(e.target.value) }))}
          />
        </div>
      </div>

      <div>
        <FieldLabel icon={Users}>{t('gender')}</FieldLabel>
        <div className="flex gap-2">
          <AmanahChip selected={values.genders.length === 0} onClick={() => setValues((v) => ({ ...v, genders: [] }))}>
            {tCommon('all')}
          </AmanahChip>
          {GENDER_OPTIONS.map((option) => (
            <AmanahChip
              key={option.value}
              selected={values.genders.includes(option.value)}
              onClick={() => toggleGender(option.value)}>
              {t(option.labelKey)}
            </AmanahChip>
          ))}
        </div>
      </div>

      <div>
        <FieldLabel icon={MapPin}>{t('locations')}</FieldLabel>
        <LocationPicker
          values={values.locations}
          onChange={(locations) => setValues((v) => ({ ...v, locations }))}
          placeholder={t('searchLocations')}
        />
        <p className="mt-1 text-[11px] text-muted-foreground">{t('locationsHint')}</p>
      </div>

      <div>
        <FieldLabel icon={Sparkles}>{t('interests')}</FieldLabel>
        <InterestPicker
          values={values.interests}
          onChange={(interests) => setValues((v) => ({ ...v, interests }))}
          placeholder={t('searchInterests')}
        />
        <p className="mt-1 text-[11px] text-muted-foreground">{t('interestsHint')}</p>
      </div>

      <div>
        <FieldLabel icon={Target}>{t('customAudiences')}</FieldLabel>
        <div className="mb-2 flex flex-wrap gap-2">
          <AmanahChip disabled={creating} onClick={() => createRemarketing('REMARKETING_CLICKERS')}>
            {t('remarketingClickers')}
          </AmanahChip>
          <AmanahChip disabled={creating} onClick={() => createRemarketing('REMARKETING_VIEWERS')}>
            {t('remarketingViewers')}
          </AmanahChip>
        </div>
        {audiences.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t('noAudiencesYet')}</p>
        ) : (
          <div className="space-y-1.5">
            {audiences.map((a) => {
              const selected = values.audienceIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => toggleAudience(a.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-sm',
                    selected
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border/60 bg-muted/30 text-foreground hover:bg-muted/50',
                  )}>
                  <span>
                    <span className="font-medium">{a.name}</span>
                    <span className="ml-2 text-[11px] text-muted-foreground">{a.type}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t('usersEstimate', { count: a.sizeEstimate })}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-1 text-[11px] text-muted-foreground">{t('audienceFilterHint')}</p>
      </div>
    </div>
  );
}
