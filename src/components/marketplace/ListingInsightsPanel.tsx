'use client';

import {
  BarChart3,
  Clock,
  Eye,
  Heart,
  Tag,
  TrendingUp,
} from 'lucide-react';

import { cn } from '@/lib/cn';
import { formatPrice } from '@/lib/formatPrice';
import { useListingInsightsQuery } from '@/features/marketplace/hooks/useListingLifecycle';

import { useTranslations } from 'next-intl';
import {
AmanahCard,
  AmanahCardBody,
  AmanahIcon,
  AmanahSpinner,
  AmanahTypography,
} from '@/components/shared/amanah';

function Stat({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <AmanahCard className="bg-muted/40">
      <AmanahCardBody className="px-3 py-2.5">
        <AmanahTypography
          as="p"
          variant="caption"
          muted
          className="flex items-center gap-1.5"
        >
          <AmanahIcon size={13}>
            <Icon />
          </AmanahIcon>

          {label}
        </AmanahTypography>

        <AmanahTypography
          as="p"
          variant="title"
          className={cn(
            'mt-0.5 leading-tight',
            accent && 'text-primary',
          )}
        >
          {value}
        </AmanahTypography>
      </AmanahCardBody>
    </AmanahCard>
  );
}

/**
 * How a listing is performing, for its seller.
 *
 * The bar row is a plain flex chart rather than a charting library —
 * 14 daily counts do not justify the bundle.
 */
export function ListingInsightsPanel({
  listingId,
  currency,
  isOwner,
}: {
  listingId: number;
  currency: string;
  isOwner: boolean;
}) {
  const t = useTranslations('marketplace');
  const { data: insights, isPending } =
    useListingInsightsQuery(listingId, isOwner);

  if (!isOwner) return null;

  if (isPending) {
    return (
      <div className="mt-6 flex justify-center py-6">
        <AmanahSpinner size="medium" label={t('loadingInsights')} />
      </div>
    );
  }

  if (!insights) return null;

  const peakViews = Math.max(
    ...insights.viewsByDay.map((day) => day.views),
    1,
  );

  return (
    <AmanahCard className="mt-6">
      <AmanahCardBody className="p-4">

        {/* Header */}
        <div className="mb-3 flex items-center gap-1.5">
          <AmanahIcon size={16}>
            <BarChart3 />
          </AmanahIcon>

          <AmanahTypography
            as="h2"
            variant="title"
          >
            Listing insights
          </AmanahTypography>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat
            icon={Eye}
            label={t('views')}
            value={insights.viewCount}
          />

          <Stat
            icon={Heart}
            label={t('saves')}
            value={insights.savedCount}
          />

          <Stat
            icon={Tag}
            label={t('offers')}
            value={
              insights.pendingOfferCount > 0 ? (
                <>
                  {insights.offerCount}

                  <span className="ml-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {insights.pendingOfferCount} new
                  </span>
                </>
              ) : (
                insights.offerCount
              )
            }
            accent={insights.pendingOfferCount > 0}
          />

          <Stat
            icon={TrendingUp}
            label={t('viewsPerDay')}
            value={insights.viewsPerDay}
          />

          <Stat
            icon={Tag}
            label={t('bestOffer')}
            value={
              insights.highestOffer === null
                ? '—'
                : formatPrice(
                    insights.highestOffer,
                    currency,
                  )
            }
          />

          <Stat
            icon={Clock}
            label={t('expiresInLabel')}
            value={
              insights.daysUntilExpiry === null
                ? t('never')
                : `${Math.max(
                    insights.daysUntilExpiry,
                    0,
                  )}d`
            }
          />
        </div>

        {/* Views chart */}
        <div className="mt-4">
          <AmanahTypography
            as="p"
            variant="caption"
            muted
            className="mb-1.5"
          >
            Views over the last 14 days
          </AmanahTypography>

          <div className="flex h-16 items-end gap-1">
            {insights.viewsByDay.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.views} view${
                  day.views === 1 ? '' : 's'
                }`}
                className="flex-1 rounded-t bg-[var(--amanah-primary)]/70 transition-colors hover:bg-[var(--amanah-primary)]"
                style={{
                  height: `${Math.max(
                    (day.views / peakViews) * 100,
                    4,
                  )}%`,
                }}
              />
            ))}
          </div>
        </div>

      </AmanahCardBody>
    </AmanahCard>
  );
}