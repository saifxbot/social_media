'use client';

import { ComponentType } from 'react';
import { Megaphone, MousePointerClick, MessageCircle, Tag, ShieldCheck, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  AD_CONTENT_CATEGORY_OPTIONS,
  CAMPAIGN_OBJECTIVE_OPTIONS,
  CampaignFormValues,
  isProhibitedAdContentCategory,
} from '@/components/ads-manager/campaignForm';
import { FieldLabel } from '@/components/ads-manager/FieldLabel';
import { AmanahInput } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

const OBJECTIVE_ICONS: Record<CampaignFormValues['objective'], ComponentType<{ className?: string }>> = {
  AWARENESS: Megaphone,
  TRAFFIC: MousePointerClick,
  ENGAGEMENT: MessageCircle,
};

export function ObjectiveStep({
  values,
  setValues,
}: {
  values: CampaignFormValues;
  setValues: (updater: (v: CampaignFormValues) => CampaignFormValues) => void;
}) {
  const t = useTranslations('adsManager');

  return (
    <div className="space-y-6">
      <div>
        <FieldLabel icon={Tag}>{t('campaignName')}</FieldLabel>
        <AmanahInput
          type="text"
          value={values.name}
          onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
          placeholder={t('campaignNamePlaceholder')}
        />
      </div>

      <div>
        <p className="mb-3 text-sm font-semibold text-foreground">{t('chooseObjective')}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {CAMPAIGN_OBJECTIVE_OPTIONS.map((option) => {
            const Icon = OBJECTIVE_ICONS[option.value];
            const isSelected = values.objective === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setValues((v) => ({ ...v, objective: option.value }))}
                className={cn(
                  'flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition-colors',
                  isSelected ? 'border-primary bg-primary/5' : 'border-border bg-muted/20 hover:bg-muted/40',
                )}>
                <span
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-full',
                    isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                  )}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold text-foreground">{t(option.labelKey)}</span>
                <span className="text-xs text-muted-foreground">{t(option.descriptionKey)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <FieldLabel icon={ShieldCheck}>{t('contentCategory')}</FieldLabel>
        <p className="mb-3 text-xs text-muted-foreground">{t('contentCategoryHint')}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {AD_CONTENT_CATEGORY_OPTIONS.map((option) => {
            const isSelected = values.contentCategory === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setValues((v) => ({ ...v, contentCategory: option.value }))}
                className={cn(
                  'flex flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors',
                  option.prohibited
                    ? isSelected
                      ? 'border-destructive bg-destructive/10'
                      : 'border-destructive/30 bg-destructive/5 hover:bg-destructive/10'
                    : isSelected
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-muted/20 hover:bg-muted/40',
                )}>
                <span
                  className={cn(
                    'text-sm font-semibold',
                    option.prohibited ? 'text-destructive' : 'text-foreground',
                  )}>
                  {t(option.labelKey)}
                </span>
                <span className={cn('text-xs', option.prohibited ? 'text-destructive/80' : 'text-muted-foreground')}>
                  {t(option.descriptionKey)}
                </span>
              </button>
            );
          })}
        </div>
        {isProhibitedAdContentCategory(values.contentCategory) && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('prohibitedCategoryWarning')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
