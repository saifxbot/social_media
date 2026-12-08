'use client';

import { ChannelBannerFallback } from '@/components/channel/ChannelBannerFallback';
import { CheckCircle, Globe, MapPin, MessageCircle, Send, Users } from 'lucide-react';
import { AmanahImage } from '@/components/shared/amanah';
import { translateBusinessPageCategory } from '@/lib/businessPage/categories';
import { useTranslations } from 'next-intl';

export type PageCreatePreviewProps = {
  name: string;
  category: string;
  bio: string;
  about: string;
  location: string;
  logoPreview: string | null;
  coverPreview: string | null;
  initials: string;
};

export function PageCreatePreview({
  name,
  category,
  bio,
  about,
  location,
  logoPreview,
  coverPreview,
  initials,
}: PageCreatePreviewProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const displayName = name.trim() || t('previewFallbackName');
  const displayCategory = category ? translateBusinessPageCategory(t, category) : t('previewFallbackCategory');
  const displayLocation = location.trim() || t('previewFallbackLocation');
  const displayBio = bio.trim() || t('previewFallbackBio');
  const displayAbout = about.trim() || t('previewFallbackAbout');

  const slug =
    displayName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'your-page';

  const primaryAction = (
    <>
      <Send className="h-3.5 w-3.5" />
      {tCommon('message')}
    </>
  );

  return (
    <div className="lg:sticky lg:top-6 lg:self-start">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('previewLabel')}</p>
      <div className="overflow-hidden rounded-2xl border border-border/50 bg-card/80 shadow-lg">
        <div className="flex items-center gap-2 border-b border-border/40 bg-background/80 px-3 py-2">
          <div className="flex gap-1">
            <span className="h-2 w-2 rounded-full bg-red-400/80" />
            <span className="h-2 w-2 rounded-full bg-amber-400/80" />
            <span className="h-2 w-2 rounded-full bg-green-400/80" />
          </div>
          <div className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-background/60 px-2 py-1 text-[10px] text-muted-foreground">
            <Globe className="h-3 w-3 shrink-0" />
            <span className="truncate">amanah.app/pages/{slug}</span>
          </div>
        </div>

        <div className="relative h-28 overflow-hidden bg-gradient-to-br from-primary/50 via-primary/30 to-primary/10">
          {coverPreview ? (
            <AmanahImage
              src={coverPreview}
              alt={t('previewCoverAlt')}
              variant="cover"
              className="h-full w-full object-cover"
            />
          ) : (
            <ChannelBannerFallback name={displayName} textClassName="text-lg sm:text-lg" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-card/90 to-transparent" />
        </div>

        <div className="relative px-4 pb-4">
          <div className="-mt-8 mb-3 flex items-end gap-3">
            {logoPreview ? (
              <AmanahImage
                src={logoPreview}
                alt={t('logoAlt')}
                variant="avatar"
                className="h-14 w-14 rounded-full border-4 border-card object-cover shadow-md"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full border-4 border-card bg-gradient-to-br from-teal-500 to-teal-700 text-sm font-bold text-white shadow-md">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex items-center gap-1.5">
                <p className="truncate text-sm font-bold text-foreground">{displayName}</p>
                <CheckCircle className="h-3.5 w-3.5 shrink-0 fill-primary text-background" />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {displayCategory}
                <span className="mx-1 text-muted-foreground/40">·</span>
                {displayLocation}
              </p>
            </div>
          </div>

          <div className="mb-3 flex gap-2">
            <button
              type="button"
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-border/60 py-1.5 text-[11px] font-medium text-foreground">
              <Users className="h-3 w-3" />
              {t('followPage')}
            </button>
            <button
              type="button"
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-primary py-1.5 text-[11px] font-semibold text-primary-foreground">
              {primaryAction}
            </button>
          </div>

          <p className="mb-3 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{displayBio}</p>

          <div className="mb-3 rounded-xl border border-border/40 bg-background/40 p-3">
            <p className="mb-1.5 text-[11px] font-semibold text-foreground">{t('about')}</p>
            <p className="line-clamp-3 text-[10px] leading-relaxed text-muted-foreground">{displayAbout}</p>
            <div className="mt-2 flex items-center gap-1 text-[10px] text-muted-foreground">
              <MapPin className="h-3 w-3" />
              {displayLocation}
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold text-foreground">{t('recentPosts')}</p>
            <div className="space-y-2">
              {[0, 1].map((i) => (
                <div key={i} className="rounded-lg border border-border/30 bg-background/30 p-2">
                  <div className="mb-2 flex items-center gap-2">
                    <div className="h-6 w-6 rounded-full bg-primary/20" />
                    <div className="h-2 flex-1 rounded bg-border/40" />
                  </div>
                  <div className="mb-1 h-2 w-3/4 rounded bg-border/30" />
                  <div className="h-16 rounded-md bg-border/20" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-2 flex items-center justify-center gap-1 text-xs font-medium text-foreground/70">
        <MessageCircle className="h-3 w-3" />
        {t('previewUpdatesHint')}
      </p>
    </div>
  );
}
