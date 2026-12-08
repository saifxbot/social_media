'use client';

import { Heart } from 'lucide-react';
import { useSavedListingsQuery } from '@/features/marketplace/hooks/useSavedListingsQuery';
import { SomethingWentWrong } from '@/components/shared/ui/feedback';
import { AmanahSkeleton, AmanahEmptyState } from '@/components/shared/amanah';
import { MarketplaceCard } from './MarketplaceCard';
import { useTranslations } from 'next-intl';

const GRID_CLASSES = 'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-4';

export function SavedListingsGrid() {
  const t = useTranslations('marketplace');
  const { data: listings, isPending, isError } = useSavedListingsQuery();

  if (isPending) {
    return (
      <div className={GRID_CLASSES}>
        {Array.from({ length: 8 }).map((_, i) => (
          <AmanahSkeleton
            key={i}
            className="w-full rounded-2xl border border-border/60 shadow-sm"
            style={{ aspectRatio: '1/1' }}
          />
        ))}
      </div>
    );
  }

  if (isError) return <SomethingWentWrong />;

  if (!listings.length) {
    return (
      <AmanahEmptyState
        icon={<Heart className="h-6 w-6" />}
        title={t('noSavedYetTitle')}
        description={t('noSavedYetDescription')}
        className="rounded-2xl border border-dashed border-border"
      />
    );
  }

  return (
    <div className={GRID_CLASSES}>
      {listings.map((listing) => (
        <MarketplaceCard key={listing.id} listing={listing} />
      ))}
    </div>
  );
}