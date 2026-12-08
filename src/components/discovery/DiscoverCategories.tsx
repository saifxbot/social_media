'use client';

import { useCallback, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  Compass,
  HeartPulse,
  ShoppingBag,
  BookOpen,
  Wallet,
  Plane,
  Users,
  Gamepad2,
  Music,
  GraduationCap,
  Tv,
  FlaskConical,
  UtensilsCrossed,
  Dumbbell,
  Shirt,
  Palette,
  Laugh,
  PawPrint,
  Folder,
  Newspaper,
  Briefcase,
  Sparkles,
  Hash,
  Cpu,
  Clapperboard,
  HeartHandshake,
} from 'lucide-react';
import { INTEREST_CATEGORIES } from '@/lib/interests/catalog';
import { DiscoverCategoryItem } from './DiscoverCategoryItem';

type DiscoverCategoryKey =
  | 'categoryDiscover'
  | 'categoryHealth'
  | 'categoryShop'
  | 'categoryLearn'
  | 'categoryFinance'
  | 'categoryTravel'
  | 'categorySocial'
  | 'categoryGaming'
  | 'categoryMusic'
  | 'categoryNews'
  | 'categoryEducation'
  | 'categoryEntertainment'
  | 'categoryScience'
  | 'categoryCooking'
  | 'categoryFitness'
  | 'categoryFashion'
  | 'categoryArt'
  | 'categoryComedy'
  | 'categoryPets'
  | 'categoryBusiness'
  | 'categoryOther'
  | 'categoryForYou';

export const mainCategories = [
  {
    label: 'Discover',
    labelKey: 'categoryDiscover' as DiscoverCategoryKey,
    value: 'ALL',
    icon: <Compass className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Health',
    labelKey: 'categoryHealth' as DiscoverCategoryKey,
    value: 'HEALTH',
    icon: <HeartPulse className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Shop',
    labelKey: 'categoryShop' as DiscoverCategoryKey,
    value: 'SHOP',
    icon: <ShoppingBag className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Learn',
    labelKey: 'categoryLearn' as DiscoverCategoryKey,
    value: 'LEARN',
    icon: <BookOpen className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Finance',
    labelKey: 'categoryFinance' as DiscoverCategoryKey,
    value: 'FINANCE',
    icon: <Wallet className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Travel',
    labelKey: 'categoryTravel' as DiscoverCategoryKey,
    value: 'TRAVEL',
    icon: <Plane className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Social',
    labelKey: 'categorySocial' as DiscoverCategoryKey,
    value: 'SOCIAL',
    icon: <Users className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Gaming',
    labelKey: 'categoryGaming' as DiscoverCategoryKey,
    value: 'GAMING',
    icon: <Gamepad2 className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Music',
    labelKey: 'categoryMusic' as DiscoverCategoryKey,
    value: 'MUSIC',
    icon: <Music className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'News',
    labelKey: 'categoryNews' as DiscoverCategoryKey,
    value: 'NEWS',
    icon: <Newspaper className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
];

export const extraCategories = [
  {
    label: 'Education',
    labelKey: 'categoryEducation' as DiscoverCategoryKey,
    value: 'EDUCATION',
    icon: <GraduationCap className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Entertainment',
    labelKey: 'categoryEntertainment' as DiscoverCategoryKey,
    value: 'ENTERTAINMENT',
    icon: <Tv className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Science',
    labelKey: 'categoryScience' as DiscoverCategoryKey,
    value: 'SCIENCE',
    icon: <FlaskConical className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Cooking',
    labelKey: 'categoryCooking' as DiscoverCategoryKey,
    value: 'COOKING',
    icon: <UtensilsCrossed className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Fitness',
    labelKey: 'categoryFitness' as DiscoverCategoryKey,
    value: 'FITNESS',
    icon: <Dumbbell className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Fashion',
    labelKey: 'categoryFashion' as DiscoverCategoryKey,
    value: 'FASHION',
    icon: <Shirt className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Art',
    labelKey: 'categoryArt' as DiscoverCategoryKey,
    value: 'ART',
    icon: <Palette className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Comedy',
    labelKey: 'categoryComedy' as DiscoverCategoryKey,
    value: 'COMEDY',
    icon: <Laugh className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Pets',
    labelKey: 'categoryPets' as DiscoverCategoryKey,
    value: 'PETS',
    icon: <PawPrint className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Business',
    labelKey: 'categoryBusiness' as DiscoverCategoryKey,
    value: 'BUSINESS',
    icon: <Briefcase className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
  {
    label: 'Other',
    labelKey: 'categoryOther' as DiscoverCategoryKey,
    value: 'OTHER',
    icon: <Folder className="h-5 w-5 text-[var(--amanah-primary)]" />,
    color: 'bg-white dark:bg-card',
  },
];

/** Discover tabs that have no interest category of their own; they stay after the interest tabs. */
const EXTRA_TAB_VALUES = ['SHOP', 'LEARN', 'SOCIAL', 'OTHER'];
const extraTabs = [...mainCategories, ...extraCategories].filter((item) => EXTRA_TAB_VALUES.includes(item.value));
const discoverTab = mainCategories[0];

const ICON_CLASS = 'h-5 w-5 text-[var(--amanah-primary)]';

/** One icon per interest category; anything new falls back to a generic tag. */
const INTEREST_CATEGORY_ICONS: Record<string, ReactNode> = {
  gaming: <Gamepad2 className={ICON_CLASS} />,
  music: <Music className={ICON_CLASS} />,
  education: <GraduationCap className={ICON_CLASS} />,
  entertainment: <Clapperboard className={ICON_CLASS} />,
  tech: <Cpu className={ICON_CLASS} />,
  sports: <Dumbbell className={ICON_CLASS} />,
  lifestyle: <HeartHandshake className={ICON_CLASS} />,
  news: <Newspaper className={ICON_CLASS} />,
  business: <Briefcase className={ICON_CLASS} />,
  science: <FlaskConical className={ICON_CLASS} />,
  cooking: <UtensilsCrossed className={ICON_CLASS} />,
  travel: <Plane className={ICON_CLASS} />,
  fitness: <HeartPulse className={ICON_CLASS} />,
  fashion: <Shirt className={ICON_CLASS} />,
  art: <Palette className={ICON_CLASS} />,
  comedy: <Laugh className={ICON_CLASS} />,
  pets: <PawPrint className={ICON_CLASS} />,
};

const FOR_YOU_TAB = {
  value: 'FOR_YOU',
  icon: <Sparkles className="h-5 w-5 text-[var(--amanah-primary)]" />,
  color: 'bg-white dark:bg-card',
};

type Tab = { value: string; label: string; icon: ReactNode; color: string };

function CategoryChoice({
  item,
  selected,
  onSelect,
}: {
  item: Tab;
  selected: boolean;
  onSelect?: (value: string) => void;
}) {
  const select = useCallback(() => onSelect?.(item.value), [item.value, onSelect]);
  return (
    <DiscoverCategoryItem
      icon={item.icon}
      label={item.label}
      color={item.color}
      selected={selected}
      onSelect={select}
      className="w-24 shrink-0 snap-start"
    />
  );
}

/** The viewer's saved interests (same list they picked in onboarding / Settings). */
function useMyInterestKeys() {
  const { data } = useQuery<string[]>({
    queryKey: ['users', 'me', 'interests'],
    queryFn: async () => {
      const res = await fetch('/api/users/me/interests');
      if (!res.ok) return [];
      const body = (await res.json()) as { interests?: string[] };
      return body.interests ?? [];
    },
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });
  return data;
}

export function DiscoverCategories({
  selectedCategory = 'ALL',
  onSelect,
}: {
  selectedCategory?: string;
  onSelect?: (category: string) => void;
}) {
  const t = useTranslations('discover');
  const interestsT = useTranslations('interests');
  const interestKeys = useMyInterestKeys();

  const tabs = useMemo<Tab[]>(() => {
    const mine = new Set(interestKeys ?? []);
    const categoryTabs: Array<Tab & { picked: boolean }> = INTEREST_CATEGORIES.map((category) => ({
      value: category.key,
      label: interestsT.has(`categories.${category.key}`) ? interestsT(`categories.${category.key}`) : category.label,
      icon: INTEREST_CATEGORY_ICONS[category.key] ?? <Hash className={ICON_CLASS} />,
      color: 'bg-white dark:bg-card',
      picked: category.interests.some((interest) => mine.has(interest.key)),
    }));
    // Categories the viewer picked interests in come first; catalog order is kept within each group.
    const ordered = [...categoryTabs.filter((c) => c.picked), ...categoryTabs.filter((c) => !c.picked)];
    return [
      { ...discoverTab, label: t(discoverTab.labelKey) },
      ...(mine.size > 0 ? [{ ...FOR_YOU_TAB, label: t('categoryForYou') }] : []),
      ...ordered,
      ...extraTabs.map((item) => ({ ...item, label: t(item.labelKey) })),
    ];
  }, [interestKeys, interestsT, t]);

  return (
    <section aria-label={t('discoverByCategory')} className="mb-4 w-full min-w-0">
      <div className="scrollbar-hide flex w-full snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-1 py-2">
        {tabs.map((item) => (
          <CategoryChoice key={item.value} item={item} selected={selectedCategory === item.value} onSelect={onSelect} />
        ))}
      </div>
    </section>
  );
}
