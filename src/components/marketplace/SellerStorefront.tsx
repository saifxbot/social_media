'use client';

import { useState } from 'react';
import Link from 'next/link';
import { format, formatDistanceToNow } from 'date-fns';
import { Clock, Package, Star } from 'lucide-react';
import {
  useSellerListingsQuery,
  useSellerProfileQuery,
  useSellerReviewsQuery,
} from '@/features/marketplace/hooks/useSellerQueries';
import {
  AmanahAvatar,
  AmanahSpinner,
  AmanahCard,
  AmanahCardBody,
  AmanahTabs,
  AmanahTabList,
  AmanahTab,
  AmanahTabPanel,
} from '@/components/shared/amanah';
import { MarketplaceCard } from './MarketplaceCard';
import { StarRating } from './StarRating';
import { useTranslations } from 'next-intl';

function StatTile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-muted/40 px-3 py-2.5 text-center">
      <p className="text-lg font-bold leading-tight text-foreground">{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}

function ReviewsList({ username }: { username: string }) {
  const t = useTranslations('marketplace');
  const { data: reviews, isPending } = useSellerReviewsQuery(username, 'AS_SELLER');

  if (isPending) {
    return (
      <div className="flex justify-center py-10">
        <AmanahSpinner size="medium" label={t('loadingReviews')} />
      </div>
    );
  }

  if (!reviews || reviews.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border/60 py-10 text-center text-sm text-muted-foreground">
        No reviews yet. Buyers can rate this seller after a completed deal.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {reviews.map((review) => (
        <li key={review.id}>
          <AmanahCard variant="outlined" className="rounded-xl border-border/60 bg-card">
            <AmanahCardBody className="p-3.5">
              <div className="flex items-start gap-3">
                <Link href={`/${review.rater.username}`}>
                  <AmanahAvatar
                    src={review.rater.profilePhoto || undefined}
                    name={review.rater.name}
                    size="small"
                    className="border border-border"
                  />
                </Link>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <Link href={`/${review.rater.username}`} className="text-sm font-semibold hover:underline">
                      {review.rater.name}
                    </Link>
                    <StarRating value={review.stars} size="sm" showValue={false} />
                    <span className="text-[11px] text-muted-foreground">
                      {formatDistanceToNow(new Date(review.createdAt), { addSuffix: true })}
                    </span>
                  </div>

                  {review.comment && <p className="mt-1 text-sm text-muted-foreground">{review.comment}</p>}

                  {review.listing && (
                    <Link
                      href={`/marketplace/${review.listing.id}`}
                      className="mt-1 block truncate text-[11px] text-muted-foreground/80 hover:underline">
                      on “{review.listing.title}”
                    </Link>
                  )}
                </div>
              </div>
            </AmanahCardBody>
          </AmanahCard>
        </li>
      ))}
    </ul>
  );
}

function ListingsGrid({ username, status }: { username: string; status: 'active' | 'sold' }) {
  const t = useTranslations('marketplace');
  const { data: listings, isPending } = useSellerListingsQuery(username, status);

  if (isPending) {
    return (
      <div className="flex justify-center py-10">
        <AmanahSpinner size="medium" label={t('loadingListings')} />
      </div>
    );
  }

  if (!listings || listings.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border/60 py-10 text-center text-sm text-muted-foreground">
        {status === 'sold' ? t('nothingSoldYet') : t('noListingsUp')}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {listings.map((listing) => (
        <MarketplaceCard key={listing.id} listing={listing} />
      ))}
    </div>
  );
}

/** A seller's public Marketplace page: reputation up top, then their items and reviews. */
export function SellerStorefront({ username }: { username: string }) {
  const t = useTranslations('marketplace');
  const [tab, setTab] = useState('listings');
  const { data: profile, isPending, isError } = useSellerProfileQuery(username);

  if (isPending) {
    return (
      <div className="flex justify-center py-20">
        <AmanahSpinner size="large" label={t('loadingSeller')} />
      </div>
    );
  }

  if (isError || !profile) {
    return <p className="py-20 text-center text-sm text-muted-foreground">{t('sellerNotFound')}</p>;
  }

  const { seller } = profile;

  return (
    <div className="mx-auto max-w-5xl">
      <AmanahCard variant="outlined" className="rounded-2xl border-border/60 bg-card shadow-sm">
        <AmanahCardBody className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <AmanahAvatar
              src={seller.profilePhoto || undefined}
              name={seller.name}
              className="h-16 w-16 border border-border text-xl"
            />

            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold text-foreground">{seller.name}</h1>
              <Link href={`/${seller.username}`} className="text-sm text-muted-foreground hover:underline">
                @{seller.username}
              </Link>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                <StarRating value={profile.ratingAsSeller} count={profile.ratingCountAsSeller} />
                <span className="text-xs text-muted-foreground">
                  {t('joinedOn', { date: format(new Date(profile.joinedAt), 'MMMM yyyy') })}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile
              label={t('itemsSold')}
              value={
                <span className="flex items-center justify-center gap-1.5">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  {profile.itemsSold}
                </span>
              }
            />
            <StatTile label={t('listingsLive')} value={profile.activeListingCount} />
            <StatTile
              label={t('sellerRating')}
              value={
                <span className="flex items-center justify-center gap-1.5">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {profile.ratingAsSeller?.toFixed(1) ?? '—'}
                </span>
              }
            />
            <StatTile
              label={t('responseTime')}
              value={
                <span className="flex items-center justify-center gap-1.5">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  {profile.responseTimeHours === null
                    ? '—'
                    : profile.responseTimeHours < 1
                    ? '<1h'
                    : profile.responseTimeHours < 24
                    ? `${Math.round(profile.responseTimeHours)}h`
                    : `${Math.round(profile.responseTimeHours / 24)}d`}
                </span>
              }
            />
          </div>
        </AmanahCardBody>
      </AmanahCard>

      <AmanahTabs value={tab} onValueChange={setTab} variant="underline" className="mt-6">
        <AmanahTabList className="mb-5">
          <AmanahTab value="listings">{t('listingsTab')}</AmanahTab>
          <AmanahTab value="sold">{t('soldTab')}</AmanahTab>
          <AmanahTab value="reviews">{t('reviewsTab', { count: profile.ratingCountAsSeller })}</AmanahTab>
        </AmanahTabList>

        <AmanahTabPanel value="listings">
          <ListingsGrid username={username} status="active" />
        </AmanahTabPanel>
        <AmanahTabPanel value="sold">
          <ListingsGrid username={username} status="sold" />
        </AmanahTabPanel>
        <AmanahTabPanel value="reviews">
          <ReviewsList username={username} />
        </AmanahTabPanel>
      </AmanahTabs>
    </div>
  );
}