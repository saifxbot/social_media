'use client';

import { useMemo, useRef } from 'react';
import { ImagePlus, Tag, Type, Text, Link2, MousePointerClick, X } from 'lucide-react';
import {
  AD_CREATIVE_TYPE_OPTIONS,
  CAMPAIGN_OBJECTIVE_OPTIONS,
  CampaignFormValues,
} from '@/components/ads-manager/campaignForm';
import { FieldLabel } from '@/components/ads-manager/FieldLabel';
import { AdsCopyAssistButton } from '@/components/ads-manager/AdsCopyAssistButton';
import { AmanahChip, AmanahInput, AmanahTextarea, AmanahTypography } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

export function CreativeStep({
  values,
  setValues,
}: {
  values: CampaignFormValues;
  setValues: (updater: (v: CampaignFormValues) => CampaignFormValues) => void;
}) {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isVideo = values.creativeType === 'VIDEO_AD';

  const aiContext = useMemo(() => {
    const objectiveOpt = CAMPAIGN_OBJECTIVE_OPTIONS.find((o) => o.value === values.objective);
    const objective = objectiveOpt ? t(objectiveOpt.labelKey) : values.objective;
    const parts = [
      values.name && `Campaign: ${values.name}`,
      values.adName && `Ad: ${values.adName}`,
      `Objective: ${objective}`,
      values.ctaText && `CTA: ${values.ctaText}`,
      values.interests.length > 0 && `Interests: ${values.interests.slice(0, 6).join(', ')}`,
      values.locations.length > 0 && `Locations: ${values.locations.slice(0, 4).join('; ')}`,
      values.headline && `Current headline: ${values.headline}`,
      values.description && `Current description: ${values.description}`,
    ].filter(Boolean);
    return parts.join('. ');
  }, [t, values]);

  const handlePickFile = (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;

    if (values.mediaUrl.startsWith('blob:')) URL.revokeObjectURL(values.mediaUrl);
    setValues((v) => ({ ...v, mediaUrl: URL.createObjectURL(file), mediaFile: file }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemoveFile = () => {
    if (values.mediaUrl.startsWith('blob:')) URL.revokeObjectURL(values.mediaUrl);
    setValues((v) => ({ ...v, mediaUrl: '', mediaFile: null }));
  };

  return (
    <div className="space-y-5">
      <div>
        <FieldLabel icon={Tag}>{t('adName')}</FieldLabel>
        <AmanahInput
          type="text"
          value={values.adName}
          onChange={(e) => setValues((v) => ({ ...v, adName: e.target.value }))}
          placeholder={t('adNamePlaceholder')}
        />
      </div>

      <div>
        <AmanahTypography variant="label" className="mb-2 uppercase tracking-wide text-muted-foreground">
          {t('creativeFormat')}
        </AmanahTypography>
        <div className="flex gap-2">
          {AD_CREATIVE_TYPE_OPTIONS.map((option) => (
            <AmanahChip
              key={option.value}
              selected={values.creativeType === option.value}
              onClick={() => {
                if (values.mediaUrl.startsWith('blob:')) URL.revokeObjectURL(values.mediaUrl);
                setValues((v) => ({ ...v, creativeType: option.value, mediaUrl: '', mediaFile: null }));
              }}>
              {t(option.labelKey)}
            </AmanahChip>
          ))}
        </div>
      </div>

      <div>
        <FieldLabel icon={ImagePlus}>{isVideo ? t('creativeVideo') : t('creativeImage')}</FieldLabel>
        {values.mediaUrl ? (
          <div className="relative inline-block">
            {isVideo ? (
              <video src={values.mediaUrl} controls className="h-40 w-64 rounded-xl bg-black object-cover">
                <track kind="captions" />
              </video>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={values.mediaUrl} alt="" className="h-40 w-64 rounded-xl object-cover" />
            )}
            <button
              type="button"
              onClick={handleRemoveFile}
              className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-40 w-64 flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-primary/40 text-primary transition-colors hover:bg-primary/10">
            <ImagePlus className="h-6 w-6" />
            <span className="text-xs font-medium">{isVideo ? t('addVideo') : t('addImage')}</span>
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept={isVideo ? 'video/*' : 'image/*'}
          className="hidden"
          onChange={(e) => handlePickFile(e.target.files)}
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <FieldLabel icon={Type}>{t('headline')}</FieldLabel>
          <AdsCopyAssistButton
            field="headline"
            value={values.headline}
            context={aiContext}
            onApply={(headline) => setValues((v) => ({ ...v, headline: headline.slice(0, 100) }))}
          />
        </div>
        <AmanahInput
          type="text"
          value={values.headline}
          onChange={(e) => setValues((v) => ({ ...v, headline: e.target.value }))}
          placeholder={t('headlinePlaceholder')}
          maxLength={100}
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <FieldLabel icon={Text}>{tCommon('description')}</FieldLabel>
          <AdsCopyAssistButton
            field="description"
            value={values.description}
            context={aiContext}
            onApply={(description) => setValues((v) => ({ ...v, description: description.slice(0, 500) }))}
          />
        </div>
        <AmanahTextarea
          value={values.description}
          onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
          rows={3}
          placeholder={t('descriptionPlaceholder')}
          maxLength={500}
          className="resize-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <FieldLabel icon={MousePointerClick}>{t('ctaText')}</FieldLabel>
          <AmanahInput
            type="text"
            value={values.ctaText}
            onChange={(e) => setValues((v) => ({ ...v, ctaText: e.target.value }))}
            placeholder={t('ctaPlaceholder')}
            maxLength={30}
          />
        </div>
        <div>
          <FieldLabel icon={Link2}>{t('ctaUrl')}</FieldLabel>
          <AmanahInput
            type="url"
            value={values.ctaUrl}
            onChange={(e) => setValues((v) => ({ ...v, ctaUrl: e.target.value }))}
            placeholder={t('urlPlaceholder')}
          />
        </div>
      </div>
    </div>
  );
}
