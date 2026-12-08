'use client';

import {
  LayoutGrid,
  Car,
  Home,
  Shirt,
  Laptop,
  Sofa,
  Palette,
  Baby,
  Trees,
  Dumbbell,
  BookOpen,
  Gamepad2,
  PawPrint,
  UtensilsCrossed,
  MoreHorizontal,
  ChevronUp,
} from 'lucide-react';

import { useState } from 'react';
import { cn } from '@/lib/cn';

import { useTranslations } from 'next-intl';
import {
  AmanahButton,
  AmanahCard,
  AmanahCardBody,
  AmanahTypography,
} from '@/components/shared/amanah';

interface CategoryItemProps {
  text: string;
  icon: React.ReactNode;
  color: string;
  selected?: boolean;
  onClick?: () => void;
}

export const mainCategories = [
  {
    labelKey: 'categoryAll',
    value: 'ALL',
    icon: <LayoutGrid className="h-5 w-5" />,
    color: 'bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400',
  },
  {
    labelKey: 'categoryVehicles',
    value: 'VEHICLES',
    icon: <Car className="h-5 w-5" />,
    color: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
  },
  {
    labelKey: 'categoryProperty',
    value: 'PROPERTY_RENTALS',
    icon: <Home className="h-5 w-5" />,
    color: 'bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-400',
  },
  {
    labelKey: 'categoryApparel',
    value: 'APPAREL',
    icon: <Shirt className="h-5 w-5" />,
    color: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
  },
  {
    labelKey: 'categoryElectronics',
    value: 'ELECTRONICS',
    icon: <Laptop className="h-5 w-5" />,
    color: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400',
  },
  {
    labelKey: 'categoryHomeGoods',
    value: 'HOME_GOODS',
    icon: <Sofa className="h-5 w-5" />,
    color: 'bg-green-50 text-green-600 dark:bg-green-500/10 dark:text-green-400',
  },
  {
    labelKey: 'categoryHobbies',
    value: 'HOBBIES',
    icon: <Palette className="h-5 w-5" />,
    color: 'bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400',
  },
  {
    labelKey: 'categoryFamily',
    value: 'FAMILY',
    icon: <Baby className="h-5 w-5" />,
    color: 'bg-pink-50 text-pink-600 dark:bg-pink-500/10 dark:text-pink-400',
  },
];

export const extraCategories = [
  {
    labelKey: 'categoryGarden',
    value: 'GARDEN_OUTDOOR',
    icon: <Trees className="h-5 w-5" />,
    color:
      'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  },
  {
    labelKey: 'categorySports',
    value: 'SPORTS_OUTDOORS',
    icon: <Dumbbell className="h-5 w-5" />,
    color: 'bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400',
  },
  {
    labelKey: 'categoryBooks',
    value: 'BOOKS_MEDIA',
    icon: <BookOpen className="h-5 w-5" />,
    color:
      'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  },
  {
    labelKey: 'categoryToys',
    value: 'TOYS_GAMES',
    icon: <Gamepad2 className="h-5 w-5" />,
    color:
      'bg-yellow-50 text-yellow-600 dark:bg-yellow-500/10 dark:text-yellow-400',
  },
  {
    labelKey: 'categoryPets',
    value: 'PETS_SUPPLIES',
    icon: <PawPrint className="h-5 w-5" />,
    color:
      'bg-lime-50 text-lime-600 dark:bg-lime-500/10 dark:text-lime-400',
  },
  {
    labelKey: 'categoryFood',
    value: 'FOOD',
    icon: <UtensilsCrossed className="h-5 w-5" />,
    color:
      'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-400',
  },
  {
    labelKey: 'categoryOther',
    value: 'OTHER',
    icon: <MoreHorizontal className="h-5 w-5" />,
    color:
      'bg-gray-100 text-gray-600 dark:bg-gray-500/10 dark:text-gray-400',
  },
];

/**
 * Individual category tile.
 *
 * The category itself remains a native button because it is a
 * selectable marketplace tile rather than a standard Amanah action button.
 */
const CategoryItem = ({
  icon,
  text,
  color,
  selected,
  onClick,
}: CategoryItemProps) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className="group flex w-16 shrink-0 flex-col items-center gap-2 text-xs"
    >
      <span
        className={cn(
          'flex h-14 w-14 items-center justify-center rounded-2xl ring-1 transition-all duration-200',
          color,
          selected
            ? 'scale-105 shadow-md ring-2 ring-primary'
            : 'shadow-sm ring-border/40 group-hover:-translate-y-0.5 group-hover:shadow-md',
        )}
      >
        {icon}
      </span>

      <span
        className={cn(
          'line-clamp-1 text-center font-medium text-foreground/80 transition-colors',
          selected && 'font-semibold text-primary',
        )}
      >
        {text}
      </span>
    </button>
  );
};

export const MarketplaceCategoryList = ({
  selectedCategory = 'ALL',
  onSelect,
}: {
  selectedCategory?: string;
  onSelect?: (category: string) => void;
}) => {
  const t = useTranslations('marketplace');

  return (
    <div className="space-y-1">
      {[...mainCategories, ...extraCategories].map((item) => {
        const selected = selectedCategory === item.value;

        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onSelect?.(item.value)}
            aria-pressed={selected}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition-colors',
              selected
                ? 'bg-primary/10 font-semibold text-primary'
                : 'text-foreground hover:bg-muted/70',
            )}
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                item.color,
              )}
            >
              {item.icon}
            </span>

            <span className="truncate">{t(item.labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
};

export const MarketplaceCategories = ({
  selectedCategory = 'ALL',
  onSelect,
}: {
  selectedCategory?: string;
  onSelect?: (category: string) => void;
}) => {
  const t = useTranslations('marketplace');
  const [expanded, setExpanded] = useState(false);

  const handleSelect = (value: string) => {
    onSelect?.(value);
  };

  return (
    <AmanahCard className="mb-6">
      <AmanahCardBody className="p-4">
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <AmanahTypography variant="title">
            {t('categoriesTitle')}
          </AmanahTypography>

          <AmanahTypography variant="label" muted>
            {t('browseMarketplace')}
          </AmanahTypography>
        </div>

        {/* Main categories */}
        <div className="flex flex-wrap gap-x-3 gap-y-4 sm:gap-x-5">
          {mainCategories.map((item) => (
            <CategoryItem
              key={item.value}
              icon={item.icon}
              text={t(item.labelKey)}
              color={item.color}
              selected={selectedCategory === item.value}
              onClick={() => handleSelect(item.value)}
            />
          ))}

          {/* More / Less */}
          <div className="flex w-16 shrink-0 flex-col items-center gap-2">
            <AmanahButton
              type="button"
              variant="ghost"
              size="small"
              onClick={() => setExpanded((current) => !current)}
              className={cn(
                'h-14 w-14 rounded-2xl p-0',
                expanded && 'bg-muted',
              )}
            >
              {expanded ? (
                <ChevronUp className="h-5 w-5" />
              ) : (
                <MoreHorizontal className="h-5 w-5" />
              )}
            </AmanahButton>

            <span className="text-xs font-medium text-foreground/80">
              {expanded ? t('showFewerCategories') : t('showMoreCategories')}
            </span>
          </div>
        </div>

        {/* Extra categories */}
        {expanded && (
          <div className="mt-5 border-t border-border/60 pt-5">
            <div className="flex flex-wrap gap-x-3 gap-y-4 sm:gap-x-5">
              {extraCategories.map((item) => (
                <CategoryItem
                  key={item.value}
                  icon={item.icon}
                  text={t(item.labelKey)}
                  color={item.color}
                  selected={selectedCategory === item.value}
                  onClick={() => handleSelect(item.value)}
                />
              ))}
            </div>
          </div>
        )}
      </AmanahCardBody>
    </AmanahCard>
  );
};

export function MarketplaceCategoryChips({
  selectedCategory = 'ALL',
  onSelect,
}: {
  selectedCategory?: string;
  onSelect?: (category: string) => void;
}) {
  const t = useTranslations('marketplace');
  return (
    <div className="scrollbar-hide -mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-2">
      {[...mainCategories, ...extraCategories].map((item) => {
        const selected = selectedCategory === item.value;

        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onSelect?.(item.value)}
            aria-pressed={selected}
            className={cn(
              'flex shrink-0 snap-start items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-xs font-semibold transition-colors',
              selected
                ? 'border-[var(--amanah-primary)] bg-[var(--amanah-primary-soft)] text-[var(--amanah-primary)]'
                : 'border-[var(--amanah-border)] bg-[var(--amanah-surface)] text-[var(--amanah-text-muted)] hover:bg-[var(--amanah-surface-raised)] hover:text-[var(--amanah-text)]',
            )}>
            <span className="[&>svg]:h-4 [&>svg]:w-4">{item.icon}</span>
            {t(item.labelKey)}
          </button>
        );
      })}
    </div>
  );
}
