'use client';

import { cn } from '@/lib/cn';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

const filters = [
  { id: 'all', labelKey: 'filterAll' as const, icon: '✨', color: 'from-primary to-emerald-500' },
  { id: 'photos', labelKey: 'filterPhotos' as const, icon: '📷', color: 'from-pink-500 to-rose-500' },
  { id: 'videos', labelKey: 'filterVideos' as const, icon: '🎬', color: 'from-purple-500 to-indigo-500' },
  { id: 'islamic', labelKey: 'filterIslamic' as const, icon: '🕌', color: 'from-emerald-500 to-teal-500' },
  { id: 'education', labelKey: 'filterLearn' as const, icon: '📚', color: 'from-amber-500 to-orange-500' },
  { id: 'community', labelKey: 'filterCommunity' as const, icon: '🤝', color: 'from-blue-500 to-cyan-500' },
];

export function FeedFilters() {
  const t = useTranslations('feed');
  const [activeFilter, setActiveFilter] = useState('all');

  return (
    <div className="relative">
      <div className="scrollbar-hide flex snap-x snap-mandatory gap-2 overflow-x-auto pb-2">
        {filters.map((filter) => (
          <button
            key={filter.id}
            onClick={() => setActiveFilter(filter.id)}
            className={cn(
              'group relative flex snap-start items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-all',
              activeFilter === filter.id
                ? 'scale-105 text-white shadow-lg'
                : 'border border-border/50 bg-card text-muted-foreground hover:border-border hover:bg-accent hover:text-foreground',
            )}>
            {/* Active background gradient */}
            {activeFilter === filter.id && (
              <div className={cn('absolute inset-0 rounded-xl bg-gradient-to-r opacity-100', filter.color)} />
            )}

            {/* Icon with subtle animation */}
            <span
              className={cn(
                'relative text-base transition-transform',
                activeFilter === filter.id && 'animate-bounce-subtle',
              )}>
              {filter.icon}
            </span>

            {/* Label */}
            <span className="relative">{t(filter.labelKey)}</span>

            {/* Active indicator dot */}
            {activeFilter === filter.id && (
              <span className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-white" />
            )}
          </button>
        ))}
      </div>

      {/* Gradient fade on right edge */}
      <div className="pointer-events-none absolute bottom-2 right-0 top-0 w-8 bg-gradient-to-l from-background to-transparent" />
    </div>
  );
}
