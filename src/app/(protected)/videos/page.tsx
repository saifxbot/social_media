'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { DiscoverSearch } from '@/components/discovery/DiscoverSearch';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { ThemeSwitch } from '@/components/shared/misc';
import { DiscoverPostModal } from '@/components/discovery/DiscoverPostModal';
import { VideoListing } from './components/VideoListing';
import { DiscoverCategories } from '@/components/discovery/DiscoverCategories';
import { useDebounce } from '@/hooks/useDebounce';
import { FeedShortsRow } from '@/components/posts/FeedShortsRow';

export default function VideosPage() {
  const t = useTranslations('videos');
  const searchParams = useSearchParams();
  const searchQuery = searchParams?.get('search') ?? '';
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const search = useDebounce(searchQuery, 500);
  // `?type=SHORT` (from the shorts "See all" link) shows the shorts grid; anything else is regular videos.
  const listingType = searchParams?.get('type') === 'SHORT' ? 'SHORT' : 'VIDEO';

  const navIcons = (
    <>
      <SettingsButton />
      <SupportButton />
      <NotificationBellButton />
      <MessageButton />
      <ThemeSwitch />
      <ProfileIconDropdown />
    </>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <DashboardNavbar
        title={t('pageTitle')}
        actions={
          <div className="mx-auto max-w-md flex-1">
            <DiscoverSearch />
          </div>
        }
        trailing={navIcons}
      />

      <div className="mx-auto flex w-full min-w-0 max-w-[1500px] flex-col p-6">
        <DiscoverCategories selectedCategory={selectedCategory} onSelect={setSelectedCategory} />
        {/* Reels sit once at the top, above the video grid — not mixed in between. */}
        {listingType === 'VIDEO' && !search && <FeedShortsRow />}
        <VideoListing type={listingType} search={search} category={selectedCategory} showHeading={false} />
      </div>
      <DiscoverPostModal />
    </div>
  );
}
