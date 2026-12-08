'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Users,
  FileText,
  Inbox,
  PenSquare,
  LayoutDashboard,
  BarChart2,
  MoreHorizontal,
  CheckCircle,
  Clock,
  TrendingUp,
  CircleX,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PagesScreenHeader, formatLastActive } from '@/components/pages/PagesScreenHeader';
import { translateBusinessPageCategory } from '@/lib/businessPage/categories';
import { useDialogs } from '@/hooks/useDialogs';
import {
  AmanahBadge,
  AmanahButton,
  AmanahEmptyState,
  AmanahMenu,
  AmanahMenuItem,
  AmanahSkeleton,
} from '@/components/shared/amanah';

type BusinessPage = {
  id: string;
  name: string;
  category: string;
  status: string;
  logo: string | null;
  rejectionReason: string | null;
  followersCount: number;
  viewsCount: number;
  createdAt: string;
  _count: { posts: number; follows: number };
};

// Curated accent colors matching the Replit mockup palette
const ACCENT_PALETTE = [
  { bg: 'from-orange-500/80 to-amber-400', glow: 'shadow-orange-500/20', border: 'border-l-orange-400' },
  { bg: 'from-teal-500/80 to-emerald-400', glow: 'shadow-teal-500/20', border: 'border-l-teal-400' },
  { bg: 'from-primary/80 to-blue-400', glow: 'shadow-primary/20', border: 'border-l-primary' },
  { bg: 'from-emerald-500/80 to-green-400', glow: 'shadow-emerald-500/20', border: 'border-l-emerald-400' },
  { bg: 'from-sky-500/80 to-cyan-400', glow: 'shadow-sky-500/20', border: 'border-l-sky-400' },
  { bg: 'from-violet-500/80 to-purple-400', glow: 'shadow-violet-500/20', border: 'border-l-violet-400' },
];

function getAccent(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash += id.charCodeAt(i);
  return ACCENT_PALETTE[hash % ACCENT_PALETTE.length];
}

function pageManagementLockTitle(
  status: string,
  t: (key: 'pendingApproval' | 'pageRejected' | 'pageBlocked') => string,
): string | undefined {
  if (status === 'APPROVED') return undefined;
  if (status === 'PENDING') return t('pendingApproval');
  if (status === 'REJECTED') return t('pageRejected');
  if (status === 'BLOCKED') return t('pageBlocked');
  return t('pendingApproval');
}

function PageCard({ page, onRemoved }: { page: BusinessPage; onRemoved: (id: string) => void }) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { confirm, alert } = useDialogs();
  const isApproved = page.status === 'APPROVED';
  const isPending = page.status === 'PENDING';
  const isBlocked = page.status === 'BLOCKED';
  const managementLockTitle = pageManagementLockTitle(page.status, t);
  const postsCount = page._count.posts;
  const inboxCount = 0;
  const accent =
    page.status === 'PENDING'
      ? { bg: 'from-amber-500/70 to-amber-400', glow: 'shadow-amber-500/20', border: 'border-l-amber-400' }
      : page.status === 'REJECTED'
      ? { bg: 'from-red-500/70 to-red-400', glow: 'shadow-red-500/20', border: 'border-l-red-400' }
      : page.status === 'BLOCKED'
      ? { bg: 'from-orange-500/70 to-orange-400', glow: 'shadow-orange-500/20', border: 'border-l-orange-400' }
      : getAccent(page.id);

  const initials = page.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 1)
    .toUpperCase();

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleRemovePage = useCallback(() => {
    setMenuOpen(false);
    // Paint the menu closed first so the overlay isn't competing for the same frame.
    requestAnimationFrame(() => {
      confirm({
        title: t('removePage'),
        message: t('removePageConfirm', { name: page.name }),
        onConfirm: () => {
          setTimeout(async () => {
            setRemoving(true);
            try {
              const res = await fetch(`/api/business-pages/${page.id}`, { method: 'DELETE' });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                alert({ title: t('couldNotRemovePage'), message: data.error ?? tCommon('somethingWentWrong') });
                return;
              }
              onRemoved(page.id);
            } finally {
              setRemoving(false);
            }
          }, 200);
        },
      });
    });
  }, [alert, confirm, onRemoved, page.id, page.name, t, tCommon]);

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={() => router.push(`/pages/${page.id}`)}
      onKeyDown={(e) => e.key === 'Enter' && router.push(`/pages/${page.id}`)}
      className={`bg-card dark:bg-card/80 relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-l-4 p-5 shadow-md transition-shadow hover:shadow-lg hover:shadow-black/20 ${
        accent.border
      } ${isApproved ? 'border-border dark:border-border/50' : 'border-amber-500 dark:border-amber-500/30'}`}>
      <div className="mb-4 flex items-start gap-3">
        <div className="relative flex-shrink-0">
          {page.logo ? (
            <img src={page.logo} alt={page.name} className="h-14 w-14 rounded-2xl object-cover" />
          ) : (
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${accent.bg} text-lg font-bold text-white shadow-md ${accent.glow}`}>
              {initials}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-foreground min-w-0 flex-1 truncate text-base font-semibold">{page.name}</h3>
            {isApproved && <CheckCircle className="fill-primary text-background h-4 w-4 shrink-0" />}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <AmanahBadge variant="neutral">{translateBusinessPageCategory(t, page.category)}</AmanahBadge>
            {isPending && (
              <AmanahBadge className="inline-flex items-center gap-1 !bg-amber-500/15 !text-amber-500">
                <Clock className="h-3 w-3" />
                {t('pendingReview')}
              </AmanahBadge>
            )}
            {page.status === 'REJECTED' && <AmanahBadge variant="danger">{t('rejected')}</AmanahBadge>}
            {isBlocked && <AmanahBadge className="!bg-orange-500/15 !text-orange-500">{t('blocked')}</AmanahBadge>}
          </div>
          {(page.status === 'REJECTED' || isBlocked) && page.rejectionReason && (
            <p className="text-muted-foreground mt-2 line-clamp-2 text-xs">
              <span className="text-foreground/80 font-medium">{t('reason')}</span> {page.rejectionReason}
            </p>
          )}
        </div>
        <div className="relative flex-shrink-0" ref={menuRef}>
          <AmanahButton
            variant="ghost"
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((open) => !open);
            }}
            aria-label={t('pageOptions')}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            disabled={removing}
            className="!min-h-0 !rounded-full !p-1">
            <MoreHorizontal className="h-5 w-5" />
          </AmanahButton>
          {menuOpen && (
            <AmanahMenu
              fullWidth
              className="absolute right-0 top-full z-20 mt-1 min-w-[240px]"
              onClick={(e) => e.stopPropagation()}>
              <AmanahMenuItem
                onClick={handleRemovePage}
                disabled={removing}
                icon={<CircleX className="h-5 w-5 text-[var(--amanah-text-muted)]" />}
                className="!px-4 !py-2.5">
                {t('removePage')}
              </AmanahMenuItem>
            </AmanahMenu>
          )}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        <div className="bg-muted/30 dark:bg-background/60 rounded-xl p-3 text-center">
          <Users className="text-muted-foreground mx-auto mb-1 h-4 w-4" />
          <p className="text-muted-foreground text-[10px]">{tCommon('followers')}</p>
          <p className="text-foreground text-base font-bold">{page._count.follows.toLocaleString()}</p>
        </div>
        <div className="bg-muted/30 dark:bg-background/60 rounded-xl p-3 text-center">
          <FileText className="text-muted-foreground mx-auto mb-1 h-4 w-4" />
          <p className="text-muted-foreground text-[10px]">{t('totalPosts')}</p>
          <p className="text-foreground text-base font-bold">{postsCount.toLocaleString()}</p>
        </div>
        <div className="bg-muted/30 dark:bg-background/60 relative rounded-xl p-3 text-center">
          {inboxCount > 0 && (
            <span className="bg-primary ring-card absolute right-2 top-2 h-2 w-2 rounded-full ring-2" />
          )}
          <Inbox className="text-muted-foreground mx-auto mb-1 h-4 w-4" />
          <p className="text-muted-foreground text-[10px]">{t('inbox')}</p>
          <p className="text-foreground text-base font-bold">{inboxCount}</p>
        </div>
      </div>

      {/* Action buttons — management CTAs stay locked until the page is approved */}
      <div className="grid grid-cols-3 gap-2" onClick={(e) => e.stopPropagation()}>
        {(
          [
            { label: t('createPost'), href: `/pages/${page.id}?compose=1`, Icon: PenSquare },
            { label: t('dashboard'), href: `/pages/${page.id}/dashboard`, Icon: LayoutDashboard },
            { label: t('insights'), href: `/pages/${page.id}/insights`, Icon: BarChart2 },
          ] as const
        ).map(({ label, href, Icon }) => (
          <span
            key={href}
            className={`flex min-w-0 ${managementLockTitle ? 'cursor-not-allowed' : ''}`}
            title={managementLockTitle}>
            <AmanahButton
              variant="outline"
              size="small"
              fullWidth
              disabled={!isApproved}
              className={managementLockTitle ? 'pointer-events-none' : undefined}
              onClick={isApproved ? () => router.push(href) : undefined}
              leadingIcon={<Icon className="h-3.5 w-3.5" />}>
              {label}
            </AmanahButton>
          </span>
        ))}
      </div>

      {/* Footer */}
      <div className="border-border/30 mt-3 flex items-center justify-between border-t pt-3">
        <p className="text-muted-foreground text-xs">{formatLastActive(page.createdAt, t)}</p>
        <span className="text-primary flex items-center gap-1 text-xs font-medium">
          <TrendingUp className="h-3 w-3" />
          {t('viewsThisWeek', { count: page.viewsCount.toLocaleString() })}
        </span>
      </div>
    </div>
  );
}

export default function YourPagesPage() {
  const t = useTranslations('pages');
  const { data: session } = useSession();
  const [pages, setPages] = useState<BusinessPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchPages = useCallback(async () => {
    if (!session?.user?.id) return;
    try {
      const res = await fetch('/api/business-pages');
      if (res.ok) {
        const data = await res.json();
        setPages(data.pages);
      }
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  const filteredPages = pages.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const categoryLabel = translateBusinessPageCategory(t, p.category).toLowerCase();
    return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q) || categoryLabel.includes(q);
  });

  const handlePageRemoved = useCallback((id: string) => {
    setPages((prev) => prev.filter((p) => p.id !== id));
  }, []);

  return (
    <div className="flex flex-col">
      <PagesScreenHeader
        searchPlaceholder={t('yourPagesSearchPlaceholder')}
        searchValue={search}
        onSearchChange={setSearch}
      />

      <div className="p-6">
        {/* Header */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-foreground text-2xl font-bold">{t('yourPagesTitle')}</h1>
            <p className="text-muted-foreground mt-1 text-sm">{t('yourPagesDescription')}</p>
          </div>
          <Link href="/pages/create">
            <AmanahButton leadingIcon={<Plus className="h-4 w-4" />}>{t('createNewPage')}</AmanahButton>
          </Link>
        </div>

        {/* Page grid */}
        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-2">
            {[...Array(4)].map((_, i) => (
              <AmanahSkeleton key={i} className="h-72" />
            ))}
          </div>
        ) : pages.length === 0 ? (
          <AmanahEmptyState
            icon={<Plus className="h-9 w-9" />}
            title={t('noPagesYetTitle')}
            description={t('noPagesYetDescription')}
            actionLabel={t('createFirstPage')}
            actionHref="/pages/create"
            className="border-border/60 bg-card/30 rounded-3xl border border-dashed py-24"
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-2">
            {filteredPages.map((page) => (
              <PageCard key={page.id} page={page} onRemoved={handlePageRemoved} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
