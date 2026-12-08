'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useDebounce } from '@/hooks/useDebounce';
import { DiscoverCategories } from './DiscoverCategories';
import { DiscoverCards } from './DiscoverCards';
import { DiscoverPostModal } from './DiscoverPostModal';

export function DiscoverContainer() {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const searchParams = useSearchParams();
  const rawSearch = searchParams?.get('search') ?? '';
  const search = useDebounce(rawSearch, 500);

  return (
    <>
      <DiscoverCategories selectedCategory={selectedCategory} onSelect={setSelectedCategory} />
      <DiscoverCards category={selectedCategory} search={search} />
      <DiscoverPostModal />
    </>
  );
}
