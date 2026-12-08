'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { BookOpen, Star, Compass } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PagesScreenHeader } from '@/components/pages/PagesScreenHeader';
import { AmanahBusinessPageCard, AmanahButton, AmanahEmptyState, AmanahSkeleton } from '@/components/shared/amanah';

type FollowedPage = {
  id: string;
  name: string;
  category: string;
  logo: string | null;
  coverPhoto: string | null;
  followersCount: number;
  bio: string | null;
};

export default function FollowedPagesPage() {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const [pages, setPages] = useState<FollowedPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchPages = useCallback(async () => {
    try {
      const res = await fetch('/api/business-pages/followed');
      if (res.ok) {
        const data = await res.json();
        setPages(data.pages);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  const filtered = pages.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col">
      <PagesScreenHeader
        searchPlaceholder={t('followedSearchPlaceholder')}
        searchValue={search}
        onSearchChange={setSearch}
      />

      <div className="p-6">
        <div className="mb-6 flex flex-col items-start gap-3 sm:flex-row sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground">{t('followedTitle')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('followedDescription')}</p>
          </div>
          <Link href="/pages/discover" className="shrink-0 self-start">
            <AmanahButton
              variant="outline"
              size="small"
              className="whitespace-nowrap sm:min-h-10 sm:gap-2 sm:px-6 sm:py-2.5 sm:text-base"
              leadingIcon={<Compass className="h-4 w-4" />}>
              {t('discoverMore')}
            </AmanahButton>
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <AmanahSkeleton key={i} className="h-40" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <AmanahEmptyState
            icon={<BookOpen className="h-10 w-10" />}
            title={t('noFollowedTitle')}
            description={t('noFollowedDescription')}
            actionLabel={t('discoverPages')}
            actionHref="/pages/discover"
            className="rounded-3xl border border-dashed border-border/50 py-24"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((page) => (
              <AmanahBusinessPageCard
                key={page.id}
                name={page.name}
                category={page.category}
                logo={page.logo}
                coverPhoto={page.coverPhoto}
                href={`/pages/${page.id}`}
                followerLabel={tCommon('followersCount', { count: page.followersCount.toLocaleString() })}
                identityAccessory={<Star className="h-4 w-4 fill-primary text-primary" />}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
