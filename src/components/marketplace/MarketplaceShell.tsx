'use client';

/**
 * The Marketplace layout: a persistent left rail plus whichever view the rail points at.
 *
 * Filter state lives here rather than beside the grid because the rail and the grid are
 * siblings now — the sidebar edits the filters, the grid reads them, and neither owns
 * the other. The active view is kept in the URL so every surface stays linkable.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Menu, Plus, SlidersHorizontal } from 'lucide-react';
import { AmanahButton } from '@/components/shared/amanah';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/cn';
import {
  MarketplaceBrowseFilters,
  activeFilterCount,
  defaultBrowseFilters,
} from '@/features/marketplace/browseFilters';
import { useViewerLocation } from '@/features/marketplace/hooks/useViewerLocation';
import { useMarketplaceUnreadQuery } from '@/features/marketplace/hooks/useChatQueries';
import {
  groupForView,
  LEGACY_VIEW_ALIASES,
  MARKETPLACE_VIEWS,
  MarketplaceSidebar,
  MarketplaceView,
} from './MarketplaceSidebar';
import { MarketplaceGrid } from './MarketplaceGrid';
import { CreateListingDialog } from './CreateListingDialog';
import { MyListingsGrid } from './MyListingsGrid';
import { SavedListingsGrid } from './SavedListingsGrid';
import { MyOffersList } from './MyOffersList';
import { DealsGrid } from './DealsGrid';
import { MarketplaceInbox } from './inbox/MarketplaceInbox';
import { MarketplaceCategoryChips } from './MarketplaceCategories';
import { useTranslations } from 'next-intl';

const VIEW_HEADING_KEYS: Record<MarketplaceView, { titleKey: string; subtitleKey: string }> = {
  browse: { titleKey: 'todaysPicks', subtitleKey: 'todaysPicksSubtitle' },
  inbox: { titleKey: 'inbox', subtitleKey: 'inboxSubtitle' },
  saved: { titleKey: 'saved', subtitleKey: 'savedSubtitle' },
  'offers-buying': {
    titleKey: 'yourOffers',
    subtitleKey: 'offersBuyingSubtitle',
  },
  'deals-buying': {
    titleKey: 'purchases',
    subtitleKey: 'dealsBuyingSubtitle',
  },
  'my-listings': {
    titleKey: 'yourListings',
    subtitleKey: 'myListingsSubtitle',
  },
  'offers-selling': {
    titleKey: 'offersReceived',
    subtitleKey: 'offersSellingSubtitle',
  },
  'deals-selling': {
    titleKey: 'soldTab',
    subtitleKey: 'dealsSellingSubtitle',
  },
};

export function MarketplaceShell() {
  const t = useTranslations('marketplace');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawTab = searchParams?.get('tab');
  const view: MarketplaceView = MARKETPLACE_VIEWS.includes(rawTab as MarketplaceView)
    ? (rawTab as MarketplaceView)
    : LEGACY_VIEW_ALIASES[rawTab ?? ''] ?? 'browse';

  const [filters, setFilters] = useState<MarketplaceBrowseFilters>(defaultBrowseFilters);
  const [createOpen, setCreateOpen] = useState(false);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);

  const handleOpenCreateListing = useCallback(() => {
    setCreateOpen(true);
    setMobileRailOpen(false);
  }, []);

  const rawSearch = searchParams?.get('search') ?? '';
  const search = useDebounce(rawSearch, 500);
  const debouncedMinPrice = useDebounce(filters.minPrice, 500);
  const debouncedMaxPrice = useDebounce(filters.maxPrice, 500);
  const debouncedLocation = useDebounce(filters.location, 500);

  const { coords, status: locationStatus, request: requestLocation } = useViewerLocation();

  const { data: unread } = useMarketplaceUnreadQuery();

  const patchFilters = useCallback((patch: Partial<MarketplaceBrowseFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
  }, []);

  const handleRequestLocation = useCallback(() => {
    void requestLocation();
  }, [requestLocation]);

  // Subcategories and the extra field filters belong to one category, so switching
  // category has to drop them rather than filter on keys the new one does not have.
  const handleCategorySelect = useCallback((category: string) => {
    setFilters((current) => ({
      ...current,
      category,
      subcategory: '',
      attributes: {},
    }));
    setMobileRailOpen(false);
  }, []);

  // Fold the resolved coordinates back into the filter object the feed reads.
  useEffect(() => {
    setFilters((current) => (current.coords === coords ? current : { ...current, coords }));
  }, [coords]);

  const handleViewChange = useCallback(
    (next: MarketplaceView) => {
      const params = new URLSearchParams(searchParams?.toString());

      if (next === 'browse') {
        params.delete('tab');
      } else {
        params.set('tab', next);
      }

      // The inbox's own thread/side params are meaningless anywhere else.
      params.delete('chat');
      params.delete('side');

      const base = pathname ?? '/marketplace';
      const query = params.toString();

      router.push(query ? `${base}?${query}` : base, { scroll: false });
      setMobileRailOpen(false);
    },
    [pathname, router, searchParams],
  );

  // The feed keys its cache on this object, so the debounced text inputs are substituted in
  // here rather than in state — typing should not fire a request per keystroke.
  const appliedFilters = useMemo<MarketplaceBrowseFilters>(
    () => ({
      ...filters,
      search,
      minPrice: debouncedMinPrice,
      maxPrice: debouncedMaxPrice,
      location: debouncedLocation,
    }),
    [filters, search, debouncedMinPrice, debouncedMaxPrice, debouncedLocation],
  );

  const headingKeys = VIEW_HEADING_KEYS[view];
  const heading = {
    title: t(headingKeys.titleKey),
    subtitle: t(headingKeys.subtitleKey),
  };
  const appliedCount = activeFilterCount(filters);

  const sidebar = (onClose?: () => void) => (
    <MarketplaceSidebar
      view={view}
      onViewChange={handleViewChange}
      unreadCount={unread?.total ?? 0}
      savedSearchCount={0}
      filters={filters}
      onFiltersChange={patchFilters}
      locationStatus={locationStatus}
      onRequestLocation={handleRequestLocation}
      onClose={onClose}
    />
  );

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">
      {/* Desktop rail. Sticks to the top so it stays put while the grid scrolls under it;
          4.5rem is the dashboard navbar it starts out sitting below. */}
      <aside className="sticky top-2 ml-2 mt-2 hidden h-[calc(100vh-5.5rem)] w-[232px] shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-card lg:block">
        {sidebar()}
      </aside>

      {/* Mobile slide-over. */}
      {mobileRailOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label={t('closeMenu')}
            onClick={() => setMobileRailOpen(false)}
            className="absolute inset-0 bg-black/50"
          />

          <aside className="absolute inset-y-2 left-2 w-[300px] max-w-[85vw] overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
            {sidebar(() => setMobileRailOpen(false))}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto w-full max-w-[1500px]">
          {/* Primary actions and category selection live with the browse heading;
              the sidebar stays focused on navigation and detailed filters. */}

          {view === 'browse' ? (
            <section className="mb-5">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                aria-label={t('openMenu')}
                className="relative mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm lg:hidden">
                {appliedCount > 0 ? <SlidersHorizontal className="h-4 w-4" /> : <Menu className="h-4 w-4" />}

                {(unread?.total ?? 0) > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" />
                )}
              </button>

              <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div className="flex w-full items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold tracking-tight text-foreground">
                      {rawSearch ? t('searchResults') : t('todaysPicks')}
                    </h2>

                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {rawSearch ? t('searchResultsSubtitle', { query: rawSearch }) : t('todaysPicksSubtitle')}
                    </p>
                  </div>

                  <AmanahButton
                    size="small"
                    leadingIcon={<Plus className="h-4 w-4" />}
                    onClick={handleOpenCreateListing}>
                    {t('createNewListing')}
                  </AmanahButton>
                </div>

                {appliedCount > 0 && (
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                    {appliedCount === 1
                      ? t('activeFilterOne', { count: appliedCount })
                      : t('activeFilterMany', { count: appliedCount })}
                  </span>
                )}
              </div>

              <div className="mb-4">
                <MarketplaceCategoryChips selectedCategory={filters.category} onSelect={handleCategorySelect} />
              </div>

              <MarketplaceGrid filters={appliedFilters} onCreateListing={handleOpenCreateListing} />
            </section>
          ) : (
            <div className="mb-5 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                aria-label={t('openMenu')}
                className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-muted lg:hidden">
                {view === 'browse' && appliedCount > 0 ? (
                  <SlidersHorizontal className="h-4 w-4" />
                ) : (
                  <Menu className="h-4 w-4" />
                )}

                {(unread?.total ?? 0) > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" />
                )}
              </button>

              <div className="min-w-0">
                <h2 className="truncate text-xl font-bold tracking-tight text-foreground">
                  {view === 'browse' && rawSearch ? t('resultsFor', { query: rawSearch }) : heading.title}
                </h2>

                <p className="truncate text-xs text-muted-foreground">{heading.subtitle}</p>
              </div>

              {groupForView(view) && (
                <AmanahButton
                  size="small"
                  leadingIcon={<Plus className="h-4 w-4" />}
                  onClick={handleOpenCreateListing}
                  className="ml-auto shrink-0">
                  {t('createNewListing')}
                </AmanahButton>
              )}
            </div>
          )}

          <div className={cn(view === 'inbox' && '-mx-1')}>
            {view === 'inbox' && <MarketplaceInbox />}
            {view === 'saved' && <SavedListingsGrid />}
            {view === 'offers-buying' && <MyOffersList side="buying" onCreateListing={handleOpenCreateListing} />}
            {view === 'deals-buying' && <DealsGrid side="buying" onCreateListing={handleOpenCreateListing} />}
            {view === 'my-listings' && <MyListingsGrid />}
            {view === 'offers-selling' && <MyOffersList side="selling" onCreateListing={handleOpenCreateListing} />}
            {view === 'deals-selling' && <DealsGrid side="selling" onCreateListing={handleOpenCreateListing} />}
          </div>
        </div>
      </main>

      <CreateListingDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}
