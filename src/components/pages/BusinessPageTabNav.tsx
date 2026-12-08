'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Activity, BarChart2, ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { AmanahMenu, AmanahMenuItem, AmanahTab, AmanahTabList, AmanahTabs } from '@/components/shared/amanah';

export const PRIMARY_TABS = ['All', 'About', 'Photos', 'Videos', 'Followers', 'Mentions'] as const;
export type PrimaryTab = (typeof PRIMARY_TABS)[number];
export type PageTab = PrimaryTab;

const TAB_LABEL_KEYS = {
  All: 'tabAll',
  About: 'tabAbout',
  Photos: 'tabPhotos',
  Videos: 'tabVideos',
  Followers: 'tabFollowers',
  Mentions: 'tabMentions',
} as const;

type MoreMenuItem = { id: string; label: string; icon: typeof BarChart2; href: string };

type BusinessPageTabNavProps = {
  activeTab: PageTab;
  onTabChange: (tab: PageTab) => void;
  pageId: string;
  isOwner: boolean;
};

export function BusinessPageTabNav({ activeTab, onTabChange, pageId, isOwner }: BusinessPageTabNavProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const moreItems: MoreMenuItem[] = isOwner
    ? [
        {
          id: 'dashboard',
          label: t('professionalDashboard'),
          icon: BarChart2,
          href: `/pages/${pageId}/dashboard`,
        },
        {
          id: 'insights',
          label: t('insights'),
          icon: Activity,
          href: `/pages/${pageId}/insights`,
        },
      ]
    : [];

  useEffect(() => {
    if (!moreOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [moreOpen]);

  const tabList = (
    <AmanahTabList className="!gap-1">
      {PRIMARY_TABS.map((tab) => (
        <AmanahTab key={tab} value={tab} className="!py-3 font-semibold">
          {t(TAB_LABEL_KEYS[tab])}
        </AmanahTab>
      ))}
    </AmanahTabList>
  );

  // Hide More for non-owners when there are no items left.
  if (moreItems.length === 0) {
    return (
      <div className="mt-6 border-b border-border/40">
        <AmanahTabs value={activeTab} onValueChange={(tab) => onTabChange(tab as PageTab)}>
          {tabList}
        </AmanahTabs>
      </div>
    );
  }

  return (
    <div className="mt-6 border-b border-border/40">
      <div className="flex items-stretch">
        <div className="min-w-0 flex-1">
          <AmanahTabs value={activeTab} onValueChange={(tab) => onTabChange(tab as PageTab)}>
            {tabList}
          </AmanahTabs>
        </div>

        <div ref={moreRef} className="relative shrink-0 border-l border-border/30">
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            className="relative inline-flex h-full items-center gap-1 px-4 py-3 text-sm font-semibold text-muted-foreground transition hover:text-foreground">
            {tCommon('more')}
            <ChevronDown className={cn('h-4 w-4 transition', moreOpen && 'rotate-180')} />
          </button>

          {moreOpen && (
            <AmanahMenu fullWidth className="absolute right-0 top-full z-50 mt-1 min-w-[240px]">
              {moreItems.map((item) => {
                const Icon = item.icon;
                return (
                  <AmanahMenuItem
                    key={item.id}
                    icon={<Icon className="h-4 w-4 text-[var(--amanah-text-muted)]" />}
                    onClick={() => {
                      setMoreOpen(false);
                      router.push(item.href);
                    }}
                    className="!px-4 !py-2.5">
                    {item.label}
                  </AmanahMenuItem>
                );
              })}
            </AmanahMenu>
          )}
        </div>
      </div>
    </div>
  );
}
