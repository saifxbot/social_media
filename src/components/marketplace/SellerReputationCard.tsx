'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import { ChevronRight, Clock, Package } from 'lucide-react';
import { UserSummaryAfterSetUp } from '@/types/definitions';
import { useSellerProfileQuery } from '@/features/marketplace/hooks/useSellerQueries';
import { AmanahAvatar } from '@/components/shared/amanah';
import { StarRating } from './StarRating';
import { useTranslations } from 'next-intl';

function formatResponseTime(
  hours: number | null,
  t: (key: string, values?: Record<string, number>) => string,
): string | null {
  if (hours === null) return null;
  if (hours < 1) return t('repliesWithinHour');
  if (hours < 24) return t('repliesInHours', { hours: Math.round(hours) });
  return t('repliesInDays', { days: Math.round(hours / 24) });
}

/**
 * The seller block on a listing page: rating, items sold, response time, and a link
 * through to their full storefront.
 */
export function SellerReputationCard({ seller }: { seller: UserSummaryAfterSetUp }) {
  const t = useTranslations('marketplace');
  const { data: profile } = useSellerProfileQuery(seller.username);
  const responseTime = formatResponseTime(profile?.responseTimeHours ?? null, t);

  return (
    <div className="mt-6 border-t border-border pt-4">
      <h2 className="mb-2 text-sm font-semibold text-foreground">{t('sellerRole')}</h2>

      <Link
        href={`/marketplace/seller/${seller.username}`}
        className="flex items-center gap-3 rounded-xl bg-muted/40 p-3 transition-colors hover:bg-muted/60">
        <AmanahAvatar
          src={seller.profilePhoto || undefined}
          name={seller.name ?? seller.username ?? '?'}
          size="medium"
          className="border border-border"
        />

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{seller.name}</span>

          {profile && (
            <>
              <StarRating
                value={profile.ratingAsSeller}
                count={profile.ratingCountAsSeller}
                size="sm"
                className="mt-0.5"
              />
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Package className="h-3 w-3" />
                  {t('itemsSoldCount', { count: profile.itemsSold })}
                </span>
                <span>{t('joinedOn', { date: format(new Date(profile.joinedAt), 'MMM yyyy') })}</span>
              </span>
              {responseTime && (
                <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <Clock className="h-3 w-3" />
                  {responseTime}
                </span>
              )}
            </>
          )}
        </span>

        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    </div>
  );
}