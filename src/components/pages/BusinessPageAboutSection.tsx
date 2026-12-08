'use client';

import { useCallback, useMemo, useState, type MouseEvent } from 'react';
import { Briefcase, CheckCircle, Clock, Globe, Mail, MapPin, MessageCircle, Phone, Shield, Star } from 'lucide-react';
import type { VisualMediaType } from '@prisma/client';
import { BusinessPageFollowersList } from '@/components/pages/BusinessPageFollowersList';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { AmanahButton, AmanahImage, AmanahNavItem } from '@/components/shared/amanah';
import { translateBusinessPageCategory } from '@/lib/businessPage/categories';
import { useTranslations } from 'next-intl';

type AboutNavSection = 'intro' | 'category' | 'details' | 'contact' | 'halal' | 'values';

type BusinessPageAboutSectionProps = {
  pageId: string;
  page: {
    name: string;
    category: string;
    about: string | null;
    bio: string | null;
    address: string | null;
    location: string | null;
    phone: string | null;
    website: string | null;
    openHours: string | null;
    halalCertified: boolean;
    halalCertificateNo: string | null;
    halalValidUntil: string | null;
    ourValues: string[];
    followersCount: number;
    createdAt: string;
  };
  photoPreview?: string[];
  onViewPhotos?: () => void;
  onViewFollowers?: () => void;
};

function AboutRow({
  icon: Icon,
  label,
  children,
}: {
  icon: React.ElementType;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b border-border/30 py-4 last:border-b-0">
      <p className="mb-2 text-sm font-semibold text-foreground">{label}</p>
      <div className="flex items-start gap-3 text-sm text-muted-foreground">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

function EmptyHint({ children }: { children: React.ReactNode }) {
  return <p className="text-sm italic text-muted-foreground/80">{children}</p>;
}

export function BusinessPageAboutSection({
  pageId,
  page,
  photoPreview = [],
  onViewPhotos,
  onViewFollowers,
}: BusinessPageAboutSectionProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const { showVisualMediaModal } = useVisualMediaModal();

  const openPhotoModal = useCallback(
    (index: number) => {
      showVisualMediaModal({
        visualMedia: photoPreview.map((url) => ({ type: 'PHOTO' as VisualMediaType, url })),
        initialSlide: index,
      });
    },
    [photoPreview, showVisualMediaModal],
  );

  const handlePhotoGridClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      openPhotoModal(Number(e.currentTarget.dataset.index));
    },
    [openPhotoModal],
  );

  const navSections = useMemo(() => {
    const items: { id: AboutNavSection; label: string }[] = [
      { id: 'intro', label: t('aboutIntro') },
      { id: 'category', label: t('categoryFallback') },
      { id: 'details', label: t('aboutDetails') },
      { id: 'contact', label: t('aboutContact') },
    ];
    if (page.halalCertified) items.push({ id: 'halal', label: t('aboutHalal') });
    if (page.ourValues.length > 0) items.push({ id: 'values', label: t('ourValues') });
    return items;
  }, [page.halalCertified, page.ourValues.length]);

  const [activeSection, setActiveSection] = useState<AboutNavSection>('intro');

  const websiteUrl = page.website ? (page.website.startsWith('http') ? page.website : `https://${page.website}`) : null;

  const createdLabel = new Date(page.createdAt).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const halalValidLabel = page.halalValidUntil
    ? new Date(page.halalValidUntil).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : null;

  const renderSectionContent = () => {
    switch (activeSection) {
      case 'intro':
        return (
          <div>
            <AboutRow icon={MessageCircle} label={t('bio')}>
              {page.bio ? (
                <p className="leading-relaxed text-foreground">{page.bio}</p>
              ) : (
                <EmptyHint>{t('noBioYet')}</EmptyHint>
              )}
            </AboutRow>
            <AboutRow icon={MessageCircle} label={t('about')}>
              {page.about ? (
                <p className="whitespace-pre-wrap leading-relaxed text-foreground">{page.about}</p>
              ) : (
                <EmptyHint>{t('noAboutYet')}</EmptyHint>
              )}
            </AboutRow>
          </div>
        );

      case 'category':
        return (
          <AboutRow icon={Briefcase} label={t('categoryFallback')}>
            <p className="text-foreground">{translateBusinessPageCategory(t, page.category)}</p>
          </AboutRow>
        );

      case 'details':
        return (
          <div>
            <AboutRow icon={Star} label={t('rating')}>
              <span>{t('notYetRated')}</span>
            </AboutRow>
            <AboutRow icon={Clock} label={t('hours')}>
              <span>{page.openHours || t('alwaysOpen')}</span>
            </AboutRow>
            {(page.location || page.address) && (
              <AboutRow icon={MapPin} label={t('location')}>
                <div className="space-y-1">
                  {page.location && <p className="text-foreground">{page.location}</p>}
                  {page.address && <p>{page.address}</p>}
                </div>
              </AboutRow>
            )}
            <AboutRow icon={Briefcase} label={t('pageCreated')}>
              <span>{createdLabel}</span>
            </AboutRow>
          </div>
        );

      case 'contact':
        return (
          <div>
            {page.phone ? (
              <AboutRow icon={Phone} label={t('phone')}>
                <a href={`tel:${page.phone}`} className="text-primary hover:underline">
                  {page.phone}
                </a>
              </AboutRow>
            ) : (
              <AboutRow icon={Phone} label={t('phone')}>
                <EmptyHint>{t('noPhoneYet')}</EmptyHint>
              </AboutRow>
            )}
            {websiteUrl ? (
              <AboutRow icon={Globe} label={t('website')}>
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-primary hover:underline">
                  {page.website}
                </a>
              </AboutRow>
            ) : (
              <AboutRow icon={Globe} label={t('website')}>
                <EmptyHint>{t('noWebsiteYet')}</EmptyHint>
              </AboutRow>
            )}
            <AboutRow icon={Mail} label={t('messaging')}>
              <span className="text-primary">{page.name}</span>
            </AboutRow>
            {(page.location || page.address) && (
              <AboutRow icon={MapPin} label={t('address')}>
                <div className="space-y-1">
                  {page.address && <p>{page.address}</p>}
                  {page.location && <p>{page.location}</p>}
                </div>
              </AboutRow>
            )}
          </div>
        );

      case 'halal':
        return (
          <AboutRow icon={Shield} label={t('halalCertification')}>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-green-500">
                <CheckCircle className="h-4 w-4" />
                <span className="font-semibold text-foreground">{t('halalCertifiedBusiness')}</span>
              </div>
              {page.halalCertificateNo && <p>Certificate: {page.halalCertificateNo}</p>}
              {halalValidLabel && <p>Valid until: {halalValidLabel}</p>}
            </div>
          </AboutRow>
        );

      case 'values':
        return (
          <AboutRow icon={CheckCircle} label={t('ourValues')}>
            <ul className="space-y-2">
              {page.ourValues.map((value) => (
                <li key={value} className="flex items-center gap-2 text-foreground">
                  <CheckCircle className="h-4 w-4 shrink-0 text-primary" />
                  {value}
                </li>
              ))}
            </ul>
          </AboutRow>
        );

      default:
        return null;
    }
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="overflow-hidden rounded-lg border border-border/50 bg-card/60 shadow-sm">
        <div className="grid md:grid-cols-[220px_minmax(0,1fr)]">
          <nav className="border-b border-border/40 p-2 md:border-b-0 md:border-r md:p-3">
            <ul className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
              {navSections.map((section) => (
                <li key={section.id} className="shrink-0 md:shrink">
                  <AmanahNavItem
                    active={activeSection === section.id}
                    onClick={() => setActiveSection(section.id)}
                    className="!w-auto md:!w-full">
                    {section.label}
                  </AmanahNavItem>
                </li>
              ))}
            </ul>
          </nav>

          <div className="px-4 py-2 md:px-6 md:py-4">{renderSectionContent()}</div>
        </div>
      </div>

      {photoPreview.length > 0 && (
        <div className="overflow-hidden rounded-lg border border-border/50 bg-card/60 shadow-sm">
          <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
            <h3 className="text-base font-bold text-foreground">{t('tabPhotos')}</h3>
            {onViewPhotos && (
              <AmanahButton
                variant="ghost"
                size="small"
                onClick={onViewPhotos}
                className="!min-h-0 !px-0 !py-0 !text-primary hover:!underline">
                See all
              </AmanahButton>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1 p-2 sm:grid-cols-6">
            {photoPreview.slice(0, 6).map((src, i) => (
              <button
                key={src}
                type="button"
                data-index={i}
                onClick={handlePhotoGridClick}
                className="aspect-square overflow-hidden rounded-md bg-muted/30">
                <AmanahImage src={src} alt={t('pagePhotoAlt')} variant="media" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-border/50 bg-card/60 shadow-sm">
        <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
          <h3 className="text-base font-bold text-foreground">{t('tabFollowers')}</h3>
          {onViewFollowers && page.followersCount > 0 && (
            <AmanahButton
              variant="ghost"
              size="small"
              onClick={onViewFollowers}
              className="!min-h-0 !px-0 !py-0 !text-primary hover:!underline">
              {tCommon('seeAll')}
            </AmanahButton>
          )}
        </div>
        <BusinessPageFollowersList pageId={pageId} limit={6} compact emptyMessage={t('noFollowersYet')} />
      </div>
    </div>
  );
}
