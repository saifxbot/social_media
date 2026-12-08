'use client';

import { Store } from 'lucide-react';
import { useMyListingsQuery } from '@/features/marketplace/hooks/useMyListingsQuery';
import { SomethingWentWrong } from '@/components/shared/ui/feedback';
import { AmanahSkeleton, AmanahEmptyState } from '@/components/shared/amanah';
import { MarketplaceCard } from './MarketplaceCard';
import { useTranslations } from 'next-intl';

const GRID_CLASSES = 'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-4';

export function MyListingsGrid() {
  const t = useTranslations('marketplace');
  const { data: listings, isPending, isError } = useMyListingsQuery();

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
        icon={<Store className="h-6 w-6" />}
        title={t('myListingsEmptyTitle')}
        description={t('myListingsEmptyDescription')}
        className="rounded-2xl border border-dashed border-border"
      />
    );
  }

  return (
    <div className={GRID_CLASSES}>
      {listings.map((listing) => (
        <MarketplaceCard key={listing.id} listing={listing} showOwnerActions />
      ))}
    </div>
  );
}