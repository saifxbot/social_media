'use client';

/**
 * The Facebook-style left rail: where you are in the marketplace, and — on Browse — how
 * the feed is filtered.
 *
 * Amanah design-system components are used for the reusable navigation/button/badge UI.
 * Marketplace-specific behavior remains in this feature.
 */

import { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Handshake,
  Heart,
  Inbox,
  LayoutGrid,
  Package,
  Receipt,
  ShoppingBag,
  Store,
  Tag,
  X,
} from 'lucide-react';

import {
  AmanahBadge,
  AmanahNavItem,
  AmanahTypography,
} from '@/components/shared/amanah';

import { MarketplaceBrowseFilters } from '@/features/marketplace/browseFilters';
import type { ViewerLocationStatus } from '@/features/marketplace/hooks';
import { MarketplaceFilters } from './MarketplaceFilters';
import { useTranslations } from 'next-intl';

export const MARKETPLACE_VIEWS = [
  'browse',
  'inbox',
  'saved',
  'saved-searches',
  'offers-buying',
  'deals-buying',
  'my-listings',
  'offers-selling',
  'deals-selling',
] as const;

export type MarketplaceView = (typeof MARKETPLACE_VIEWS)[number];

export type MarketplaceGroup = 'buying' | 'selling';

/**
 * `?tab=` values from before Offers and Deals were split by side.
 */
export const LEGACY_VIEW_ALIASES: Record<string, MarketplaceView> = {
  offers: 'offers-buying',
  deals: 'deals-buying',
};

interface NavItem {
  value: MarketplaceView;
  labelKey: string;
  icon: React.ElementType;
}

interface NavGroup {
  id: MarketplaceGroup;
  labelKey: string;
  icon: React.ElementType;
  items: NavItem[];
}

const TOP_ITEMS: NavItem[] = [
  {
    value: 'browse',
    labelKey: 'browseAll',
    icon: LayoutGrid,
  },
  {
    value: 'inbox',
    labelKey: 'inbox',
    icon: Inbox,
  },
];

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'buying',
    labelKey: 'buying',
    icon: ShoppingBag,
    items: [
      {
        value: 'saved',
        labelKey: 'saved',
        icon: Heart,
      },
      // {
      //   value: 'saved-searches',
      //   label: 'Saved searches',
      //   icon: Search,
      // },
      {
        value: 'offers-buying',
        labelKey: 'yourOffers',
        icon: Tag,
      },
      {
        value: 'deals-buying',
        labelKey: 'purchases',
        icon: Handshake,
      },
    ],
  },
  {
    id: 'selling',
    labelKey: 'selling',
    icon: Store,
    items: [
      {
        value: 'my-listings',
        labelKey: 'yourListings',
        icon: Package,
      },
      {
        value: 'offers-selling',
        labelKey: 'offersReceived',
        icon: Tag,
      },
      {
        value: 'deals-selling',
        labelKey: 'soldTab',
        icon: Receipt,
      },
    ],
  },
];

/** Which rail group a view hangs off, or null for the top-level rows. */
export function groupForView(view: MarketplaceView): MarketplaceGroup | null {
  return (
    NAV_GROUPS.find((group) =>
      group.items.some((item) => item.value === view),
    )?.id ?? null
  );
}

function RailSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-border/60 px-3 py-4">
      <AmanahTypography
        variant="label"
        muted
        className="mb-2 px-1 uppercase tracking-wider"
      >
        {title}
      </AmanahTypography>

      {children}
    </div>
  );
}

function NavRow({
  item,
  active,
  badge = 0,
  onSelect,
}: {
  item: NavItem;
  active: boolean;
  badge?: number;
  onSelect: () => void;
}) {
  const t = useTranslations('marketplace');
  const Icon = item.icon;

  return (
    <AmanahNavItem
      icon={<Icon className="h-5 w-5" />}
      active={active}
      onClick={onSelect}
      trailing={
        badge > 0 ? (
          <AmanahBadge variant="primary">
            {badge > 99 ? '99+' : badge}
          </AmanahBadge>
        ) : undefined
      }
    >
      {t(item.labelKey)}
    </AmanahNavItem>
  );
}

interface MarketplaceSidebarProps {
  view: MarketplaceView;
  onViewChange: (view: MarketplaceView) => void;

  /** Unread Marketplace chats across both sides — badges the Inbox row. */
  unreadCount: number;

  /** New listings across every saved search — badges the Saved searches row. */
  savedSearchCount: number;

  filters: MarketplaceBrowseFilters;
  onFiltersChange: (
    patch: Partial<MarketplaceBrowseFilters>,
  ) => void;

  locationStatus: ViewerLocationStatus;
  onRequestLocation: () => void;

  /** Mobile slide-over only. Undefined on the desktop rail. */
  onClose?: () => void;
}

export function MarketplaceSidebar({
  view,
  onViewChange,
  unreadCount,
  savedSearchCount,
  filters,
  onFiltersChange,
  locationStatus,
  onRequestLocation,
  onClose,
}: MarketplaceSidebarProps) {
  const t = useTranslations('marketplace');
  const [openGroups, setOpenGroups] = useState<MarketplaceGroup[]>(() => {
    const group = groupForView(view);

    return group ? [group] : ['buying'];
  });

  // Keep the current group open when arriving through a deep link.
  useEffect(() => {
    const group = groupForView(view);

    if (group) {
      setOpenGroups((current) =>
        current.includes(group)
          ? current
          : [...current, group],
      );
    }
  }, [view]);

  const toggleGroup = (id: MarketplaceGroup) => {
    setOpenGroups((current) =>
      current.includes(id)
        ? current.filter((group) => group !== id)
        : [...current, id],
    );
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-3 pt-4">
        <AmanahTypography
          as="h2"
          variant="heading"
          className="tracking-tight"
        >
          {t('title')}
        </AmanahTypography>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeMenu')}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Main navigation */}
      <nav className="space-y-1 px-2 pb-4">
        {TOP_ITEMS.map((item) => (
          <NavRow
            key={item.value}
            item={item}
            active={item.value === view}
            badge={
              item.value === 'inbox'
                ? unreadCount
                : 0
            }
            onSelect={() => onViewChange(item.value)}
          />
        ))}

        {/* Buying / Selling groups */}
        {NAV_GROUPS.map((group) => {
          const open = openGroups.includes(group.id);

          const holdsActiveView =
            groupForView(view) === group.id;

          const panelId = `marketplace-rail-${group.id}`;

          const groupBadge =
            group.id === 'buying' &&
            !open &&
            view !== 'saved-searches'
              ? savedSearchCount
              : 0;

          const GroupIcon = group.icon;

          return (
            <div key={group.id} className="pt-1">
              {/* Group header remains Marketplace-specific because it has
                  expandable/collapsible behavior. */}
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={open}
                aria-controls={panelId}
                className={[
                  'flex w-full items-center gap-3 rounded-[var(--amanah-radius-pill)]',
                  'px-4 py-3 text-sm transition-colors',
                  'hover:bg-[var(--amanah-hover)]',
                  holdsActiveView && !open
                    ? 'font-semibold text-[var(--amanah-primary)]'
                    : 'font-medium text-[var(--amanah-text)]',
                ].join(' ')}
              >
                <span
                  className={[
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                    holdsActiveView && !open
                      ? 'bg-[var(--amanah-primary)] text-[var(--amanah-on-primary)]'
                      : 'bg-[var(--amanah-surface-raised)] text-[var(--amanah-text-muted)]',
                  ].join(' ')}
                >
                  <GroupIcon className="h-4 w-4" />
                </span>

                <span className="flex-1 text-left">
                  {t(group.labelKey)}
                </span>

                {groupBadge > 0 && (
                  <AmanahBadge variant="primary">
                    {groupBadge > 99
                      ? '99+'
                      : groupBadge}
                  </AmanahBadge>
                )}

                <ChevronDown
                  className={[
                    'h-4 w-4 shrink-0 text-[var(--amanah-text-muted)] transition-transform',
                    open ? 'rotate-180' : '',
                  ].join(' ')}
                />
              </button>

              {/* Group items */}
              {open && (
                <div
                  id={panelId}
                  className="ml-5 mt-0.5 space-y-0.5 border-l border-[var(--amanah-border)] pl-2"
                >
                  {group.items.map((item) => (
                    <NavRow
                      key={item.value}
                      item={item}
                      active={item.value === view}
                      badge={
                        item.value === 'saved-searches'
                          ? savedSearchCount
                          : 0
                      }
                      onSelect={() =>
                        onViewChange(item.value)
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Browse-only filters */}
      {view === 'browse' && (
        <>
          <RailSection title={t('filtersFilters')}>
            <MarketplaceFilters
              filters={filters}
              onChange={onFiltersChange}
              locationStatus={locationStatus}
              onRequestLocation={onRequestLocation}
              layout="rail"
            />
          </RailSection>

        </>
      )}

      {/* Safety note */}
      <div className="mt-auto px-4 py-4">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Bell className="h-3 w-3" />
          {t('railSafetyNote')}
        </p>
      </div>
    </div>
  );
}
