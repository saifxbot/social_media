'use client';

import { useLocale, useTranslations } from 'next-intl';
import {
  Briefcase,
  Dumbbell,
  FlaskConical,
  Folder,
  Gamepad2,
  GraduationCap,
  Laugh,
  Leaf,
  Music,
  Newspaper,
  Palette,
  PawPrint,
  Plane,
  Shirt,
  Trophy,
  Tv,
  UtensilsCrossed,
  Cpu,
  type LucideIcon,
} from 'lucide-react';
import { getChannelImageUrl } from '@/components/channel/utils';
import { cn } from '@/lib/cn';

// Per-category tint and icon, mirroring the channel category enum.
const CATEGORY_STYLE: Record<string, { icon: LucideIcon; tint: string; ink: string }> = {
  GAMING: { icon: Gamepad2, tint: 'bg-slate-200 dark:bg-slate-800', ink: 'text-slate-500 dark:text-slate-300' },
  MUSIC: { icon: Music, tint: 'bg-pink-100 dark:bg-pink-950', ink: 'text-pink-500 dark:text-pink-300' },
  EDUCATION: { icon: GraduationCap, tint: 'bg-blue-100 dark:bg-blue-950', ink: 'text-blue-500 dark:text-blue-300' },
  ENTERTAINMENT: { icon: Tv, tint: 'bg-violet-100 dark:bg-violet-950', ink: 'text-violet-500 dark:text-violet-300' },
  TECH: { icon: Cpu, tint: 'bg-cyan-100 dark:bg-cyan-950', ink: 'text-cyan-600 dark:text-cyan-300' },
  SPORTS: { icon: Trophy, tint: 'bg-lime-100 dark:bg-lime-950', ink: 'text-lime-600 dark:text-lime-300' },
  LIFESTYLE: { icon: Leaf, tint: 'bg-emerald-100 dark:bg-emerald-950', ink: 'text-emerald-600 dark:text-emerald-300' },
  NEWS: { icon: Newspaper, tint: 'bg-zinc-200 dark:bg-zinc-800', ink: 'text-zinc-500 dark:text-zinc-300' },
  BUSINESS: { icon: Briefcase, tint: 'bg-purple-100 dark:bg-purple-950', ink: 'text-purple-500 dark:text-purple-300' },
  SCIENCE: { icon: FlaskConical, tint: 'bg-teal-100 dark:bg-teal-950', ink: 'text-teal-600 dark:text-teal-300' },
  COOKING: {
    icon: UtensilsCrossed,
    tint: 'bg-orange-100 dark:bg-orange-950',
    ink: 'text-orange-500 dark:text-orange-300',
  },
  TRAVEL: { icon: Plane, tint: 'bg-sky-100 dark:bg-sky-950', ink: 'text-sky-500 dark:text-sky-300' },
  FITNESS: { icon: Dumbbell, tint: 'bg-green-100 dark:bg-green-950', ink: 'text-green-600 dark:text-green-300' },
  FASHION: { icon: Shirt, tint: 'bg-rose-100 dark:bg-rose-950', ink: 'text-rose-500 dark:text-rose-300' },
  ART: { icon: Palette, tint: 'bg-amber-100 dark:bg-amber-950', ink: 'text-amber-600 dark:text-amber-300' },
  COMEDY: { icon: Laugh, tint: 'bg-yellow-100 dark:bg-yellow-950', ink: 'text-yellow-600 dark:text-yellow-300' },
  PETS: { icon: PawPrint, tint: 'bg-orange-50 dark:bg-orange-950', ink: 'text-orange-400 dark:text-orange-300' },
  OTHER: { icon: Folder, tint: 'bg-gray-200 dark:bg-gray-800', ink: 'text-gray-500 dark:text-gray-300' },
};

export function getCategoryStyle(category: string) {
  return CATEGORY_STYLE[category] ?? CATEGORY_STYLE.OTHER;
}

/** Localized label for a channel category enum value, e.g. COOKING -> "Cooking". */
export function useCategoryLabel() {
  const tDiscover = useTranslations('discover');
  const tVideos = useTranslations('videos');
  return (category: string) => {
    const key = `category${category.charAt(0)}${category.slice(1).toLowerCase()}`;
    if (tDiscover.has(key)) return tDiscover(key);
    if (tVideos.has(key)) return tVideos(key);
    return category.charAt(0) + category.slice(1).toLowerCase();
  };
}

/** Compact subscriber count, e.g. 420000 -> "420K". */
export function useCompactNumber() {
  const locale = useLocale();
  const formatter = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  return (value: number) => formatter.format(value);
}

const AVATAR_PALETTE = [
  'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
];

export function ChannelAvatar({
  name,
  avatar,
  className,
}: {
  name: string;
  avatar: string | null;
  className?: string;
}) {
  const src = getChannelImageUrl(avatar);
  const palette =
    AVATAR_PALETTE[Array.from(name).reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_PALETTE.length];

  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold',
        !src && palette,
        className,
      )}>
      {src ? (
        <img src={src} alt={name} className="h-full w-full object-cover" />
      ) : (
        name.trim().charAt(0).toUpperCase() || '?'
      )}
    </div>
  );
}
