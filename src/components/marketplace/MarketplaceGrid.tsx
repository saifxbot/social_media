'use client';

import { useEffect, useRef } from 'react';
import { PackageSearch } from 'lucide-react';

import useOnScreen from '@/hooks/useOnScreen';
import { useMarketplaceFeed } from '@/features/marketplace/hooks/useMarketplaceFeed';
import {
  MarketplaceBrowseFilters,
  activeFilterCount,
} from '@/features/marketplace/browseFilters';

import {
  AmanahButton,
  AmanahCard,
  AmanahCardBody,
  AmanahSkeleton,
  AmanahTypography,
} from '@/components/shared/amanah';

import {
  AllCaughtUp,
  SomethingWentWrong,
} from '@/components/shared/ui/feedback';

import { MarketplaceCard } from './MarketplaceCard';
import { useTranslations } from 'next-intl';

const SKELETON_COUNT = 12;

// Marketplace-specific grid layout remains here.
// Amanah is used for the reusable card/skeleton UI inside the grid.
const GRID_CLASSES =
  'grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] sm:gap-4';

function CardSkeleton() {
  return (
    <AmanahCard
      variant="outlined"
      className="flex w-full flex-col overflow-hidden"
    >
      {/* Image skeleton */}
      <AmanahSkeleton
        className="aspect-[4/3] w-full rounded-none"
      />

      <AmanahCardBody className="space-y-2 p-3">
        {/* Price */}
        <AmanahSkeleton className="h-5 w-1/2" />

        {/* Title */}
        <AmanahSkeleton className="h-4 w-full" />

        {/* Location / metadata */}
        <AmanahSkeleton className="h-3.5 w-2/3" />
      </AmanahCardBody>
    </AmanahCard>
  );
}

function GridSkeleton({ count }: { count: number }) {
  const t = useTranslations('marketplace');
  return (
    <div className={GRID_CLASSES}>
      {Array.from({ length: count }).map((_, index) => (
        <CardSkeleton key={index} />
      ))}
    </div>
  );
}

function EmptyListings({
  filters,
  onCreateListing,
}: {
  filters: MarketplaceBrowseFilters;
  onCreateListing?: () => void;
}) {
  const t = useTranslations('marketplace');
  const isFiltered =
    Boolean(filters.search) || activeFilterCount(filters) > 0;

  return (
    <AmanahCard
      variant="outlined"
      className="border-dashed"
    >
      <AmanahCardBody className="flex flex-col items-center gap-3 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--amanah-surface-raised)] text-[var(--amanah-text-muted)]">
          <PackageSearch className="h-6 w-6" />
        </div>

        <AmanahTypography
          variant="title"
          className="font-semibold"
        >
          {filters.search
            ? t('noListingsMatchSearch', { query: filters.search })
            : t('noListingsInCategory')}
        </AmanahTypography>

        <AmanahTypography
          variant="label"
          muted
          className="max-w-md"
        >
          {isFiltered ? t('tryWideningFilters') : t('beFirstToPost')}
        </AmanahTypography>

        {!isFiltered && onCreateListing && (
          <AmanahButton onClick={onCreateListing}>{t('createNewListing')}</AmanahButton>
        )}
      </AmanahCardBody>
    </AmanahCard>
  );
}

export const MarketplaceGrid = ({
  filters,
  onCreateListing,
}: {
  filters: MarketplaceBrowseFilters;
  onCreateListing?: () => void;
}) => {
  const t = useTranslations('marketplace');
  const bottomRef = useRef<HTMLDivElement>(null);

  const isBottomOnScreen = useOnScreen(bottomRef);

  const {
    data,
    isPending,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    waitingForCoords,
  } = useMarketplaceFeed(filters);

  useEffect(() => {
    if (
      isBottomOnScreen &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      fetchNextPage();
    }
  }, [
    isBottomOnScreen,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  ]);

  // Query waits for browser coordinates.
  // Keep showing skeletons instead of an error while location is resolving.
  if (isPending || waitingForCoords) {
    return <GridSkeleton count={SKELETON_COUNT} />;
  }

  if (isError) {
    return <SomethingWentWrong />;
  }

  const listings = data.pages.flat();

  if (!listings.length) {
    return <EmptyListings filters={filters} onCreateListing={onCreateListing} />;
  }

  return (
    <div className="space-y-6">
      <p className="text-xs font-medium text-muted-foreground">
        {hasNextPage
          ? t('listingsShowingManyMore', {
              count: listings.length.toLocaleString(),
            })
          : listings.length === 1
            ? t('listingsShowingOne', {
                count: listings.length.toLocaleString(),
              })
            : t('listingsShowingMany', {
                count: listings.length.toLocaleString(),
              })}
      </p>

      {/* Marketplace listings */}
      <div className={GRID_CLASSES}>
        {listings.map((listing) => (
          <MarketplaceCard
            key={listing.id}
            listing={listing}
            showMissingDistance={filters.sort === 'distance'}
          />
        ))}
      </div>

      {/* Infinite-scroll trigger */}
      <div
        ref={bottomRef}
        className="min-h-[16px]"
      >
        {isFetchingNextPage && (
          <div className="mt-6">
            <GridSkeleton count={4} />
          </div>
        )}
      </div>

      {/* End of feed */}
      {!isFetchingNextPage && !hasNextPage && (
        <AllCaughtUp />
      )}
    </div>
  );
};
