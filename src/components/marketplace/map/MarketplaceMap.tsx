'use client';

/**
 * Browse-on-a-map. Loads the canvas only in the browser, since Leaflet reaches for
 * `window` as soon as it is imported.
 *
 * Only listings the seller gave a location to can be pinned, so the count that could not
 * be placed is reported rather than hidden — a map that quietly drops half the results
 * would read as "there is nothing near me".
 */
import dynamic from 'next/dynamic';
import { Loader2, MapPinOff } from 'lucide-react';
import { MarketplaceBrowseFilters } from '@/features/marketplace/browseFilters';
import { useMarketplaceMapQuery } from '@/features/marketplace/hooks/useMarketplaceMapQuery';
import { SomethingWentWrong } from '@/components/shared/ui/feedback';
import { useTranslations } from 'next-intl';

const MarketplaceMapCanvas = dynamic(
  () => import('./MarketplaceMapCanvas').then((mod) => mod.MarketplaceMapCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center rounded-2xl border border-border/60 bg-card">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    ),
  },
);

const MAP_HEIGHT = 'h-[clamp(420px,calc(100vh-15rem),760px)]';

export function MarketplaceMap({ filters }: { filters: MarketplaceBrowseFilters }) {
  const t = useTranslations('marketplace');
  const { data, isPending, isError, waitingForCoords } = useMarketplaceMapQuery(filters);

  if (isError) return <SomethingWentWrong />;

  if (isPending || waitingForCoords) {
    return (
      <div className={`${MAP_HEIGHT} flex w-full items-center justify-center rounded-2xl border border-border/60 bg-card`}>
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (data.mappable.length === 0) {
    return (
      <div
        className={`${MAP_HEIGHT} flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border/60 px-6 text-center`}>
        <MapPinOff className="h-6 w-6 text-muted-foreground" />
        <p className="text-sm font-semibold text-foreground">{t('nothingToMap')}</p>
        <p className="max-w-sm text-xs text-muted-foreground">
          {data.unmappable > 0
            ? data.unmappable === 1
              ? t('unmappableOne', { count: data.unmappable })
              : t('unmappableMany', { count: data.unmappable })
            : t('noListingsMatchFilters')}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className={`${MAP_HEIGHT} w-full overflow-hidden rounded-2xl border border-border/60`}>
        <MarketplaceMapCanvas listings={data.mappable} />
      </div>

      <p className="text-xs text-muted-foreground">
        {data.mappable.length === 1
          ? t('showingOnMapOne', { count: data.mappable.length })
          : t('showingOnMapMany', { count: data.mappable.length })}
        {data.unmappable > 0 && ` · ${t('moreNoLocation', { count: data.unmappable })}`}
      </p>
    </div>
  );
}
