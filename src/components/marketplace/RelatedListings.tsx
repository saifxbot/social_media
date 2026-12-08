'use client';

import { GetMarketplaceListing } from '@/types/definitions';
import { useRelatedListingsQuery } from '@/features/marketplace/hooks/useRelatedListingsQuery';
import { AmanahTypography, AmanahSkeleton } from '@/components/shared/amanah';
import { MarketplaceCard } from './MarketplaceCard';
import { useTranslations } from 'next-intl';

function ListingRow({ title, listings }: { title: string; listings: GetMarketplaceListing[] }) {
  if (!listings.length) return null;

  return (
    <section className="mt-8">
      <AmanahTypography as="h2" variant="heading" className="mb-3 text-base font-semibold">
        {title}
      </AmanahTypography>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
        {listings.map((listing) => (
          <MarketplaceCard key={listing.id} listing={listing} />
        ))}
      </div>
    </section>
  );
}

function RowSkeleton() {
  return (
    <div className="mt-8">
      <AmanahSkeleton className="mb-3 h-5 w-40" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <AmanahSkeleton
            key={i}
            className="rounded-2xl border border-border/60"
            style={{ aspectRatio: '3/4' }}
          />
        ))}
      </div>
    </div>
  );
}

export function RelatedListings({ listingId, sellerName }: { listingId: number; sellerName: string }) {
  const t = useTranslations('marketplace');
  const { data, isPending, isError } = useRelatedListingsQuery(listingId);

  if (isPending) return <RowSkeleton />;
  // Related rows are supplementary — a failure here should not interrupt the listing itself.
  if (isError) return null;

  return (
    <>
      <ListingRow title={t('moreFromSeller', { name: sellerName })} listings={data.fromSeller} />
      <ListingRow title={t('similarListings')} listings={data.similar} />
    </>
  );
}