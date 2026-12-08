'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { trackConfirmedAction } from '@/lib/event-tracker';
import { PagesScreenHeader } from '@/components/pages/PagesScreenHeader';
import { AmanahBusinessPageCard, AmanahButton, AmanahEmptyState, AmanahSkeleton } from '@/components/shared/amanah';

export type DiscoverPage = {
  id: string;
  name: string;
  category: string;
  bio: string | null;
  logo: string | null;
  coverPhoto: string | null;
  location: string | null;
  followersCount: number;
  postsCount: number;
  isFollowing: boolean;
};

const DISMISSED_KEY = 'amanah_dismissed_discover_pages';

function loadDismissed(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function saveDismissed(ids: Set<string>) {
  localStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids]));
}

function DiscoverPageCard({
  page,
  onFollow,
  onDismiss,
  followLoading,
}: {
  page: DiscoverPage;
  onFollow: (pageId: string) => void;
  onDismiss: (pageId: string) => void;
  followLoading: boolean;
}) {
  const t = useTranslations('pages');
  const followerLabel =
    page.followersCount === 0 ? t('beFirstToFollowPage') : t('followersPeopleFollow', { count: page.followersCount });
  return (
    <AmanahBusinessPageCard
      name={page.name}
      category={page.category}
      logo={page.logo}
      coverPhoto={page.coverPhoto}
      location={page.location}
      href={`/pages/${page.id}`}
      followerLabel={followerLabel}
      followed={page.isFollowing}
      followLoading={followLoading}
      onFollow={() => onFollow(page.id)}
      coverAction={
        <AmanahButton
          variant="secondary"
          size="small"
          onClick={() => onDismiss(page.id)}
          aria-label={t('dismissPage', { name: page.name })}
          className="!absolute !end-2 !top-2 !min-h-0 !rounded-full !p-2 shadow-sm">
          <X className="h-4 w-4" />
        </AmanahButton>
      }
    />
  );
}

export default function DiscoverPagesPage() {
  const t = useTranslations('pages');
  const [pages, setPages] = useState<DiscoverPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [followLoadingId, setFollowLoadingId] = useState<string | null>(null);

  const fetchDiscover = useCallback(async () => {
    try {
      const res = await fetch('/api/business-pages/discover');
      if (res.ok) {
        const data = await res.json();
        setPages(data.pages);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setDismissed(loadDismissed());
    fetchDiscover();
  }, [fetchDiscover]);

  const visiblePages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pages.filter((p) => {
      if (dismissed.has(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.location?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [pages, dismissed, search]);

  const handleDismiss = (pageId: string) => {
    setDismissed((prev) => {
      const next = new Set(prev);
      next.add(pageId);
      saveDismissed(next);
      return next;
    });
  };

  const handleFollow = async (pageId: string) => {
    setFollowLoadingId(pageId);
    try {
      const res = await fetch(`/api/business-pages/${pageId}/follow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'discover' }),
      });
      if (res.ok) {
        const data = await res.json();
        setPages((prev) => prev.map((p) => (p.id === pageId ? { ...p, isFollowing: data.following } : p)));
        if (data.following === true) trackConfirmedAction('follow');
      }
    } finally {
      setFollowLoadingId(null);
    }
  };

  return (
    <div className="flex flex-col">
      <PagesScreenHeader
        searchPlaceholder={t('discoverSearchPlaceholder')}
        searchValue={search}
        onSearchChange={setSearch}
      />

      <div className="p-6">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground">{t('discoverTitle')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('suggestedForYou')}</p>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <AmanahSkeleton key={i} className="h-72" />
            ))}
          </div>
        ) : visiblePages.length === 0 ? (
          <AmanahEmptyState
            icon={<UserPlus className="h-10 w-10" />}
            title={t('noDiscoverTitle')}
            description={search ? t('noDiscoverSearchDescription') : t('noDiscoverDescription')}
            actionLabel={t('viewFollowedPages')}
            actionHref="/pages/followed"
            className="rounded-3xl border border-dashed border-border/50 py-24"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePages.map((page) => (
              <DiscoverPageCard
                key={page.id}
                page={page}
                onFollow={handleFollow}
                onDismiss={handleDismiss}
                followLoading={followLoadingId === page.id}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
