'use client';

import React from 'react';
import { SearchX } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AmanahEmptyState, AmanahIcon } from '@/components/shared/amanah';

export function DiscoverEmptyState({ search }: { search?: string }) {
  const t = useTranslations('discover');
  return (
    <AmanahEmptyState
      icon={
        <AmanahIcon size={24}>
          <SearchX />
        </AmanahIcon>
      }
      title={search ? t('noMatchingPosts') : t('noPostsYet')}
      description={search ? t('noPostsMatch', { query: search }) : t('noPostsInCategory')}
    />
  );
}
