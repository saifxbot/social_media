'use client';

import { useActiveRouteChecker } from '@/hooks/useActiveRouteChecker';
import { cn } from '@/lib/cn';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ButtonNaked } from '@/components/shared/ui/button';
import { ChevronDown, ChevronUp, ListVideo, X } from 'lucide-react';
import { usePlaylistsQuery } from '@/features/playlists/hooks/usePlaylistsQuery';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

function PlaylistsModal({
  anchorRect,
  onClose,
}: {
  anchorRect: { top: number; left: number; bottom: number };
  onClose: () => void;
}) {
  const t = useTranslations('videos');
  const { data, isLoading } = usePlaylistsQuery();
  const playlists = data?.playlists ?? [];
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Close on Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  if (!mounted) return null;

  const PANEL_WIDTH = 320;
  const MARGIN = 8;
  const left = Math.min(anchorRect.left, window.innerWidth - PANEL_WIDTH - MARGIN);
  const maxTop = window.innerHeight - 420 - MARGIN;
  const top = Math.max(MARGIN, Math.min(anchorRect.top, maxTop));

  return createPortal(
    <>
      {/* Backdrop — transparent, only to capture outside clicks */}
      <div className="fixed inset-0 z-[9998]" onClick={onClose} />

      {/* Panel — anchored next to the Playlists menu item */}
      <div
        style={{ top, left, width: PANEL_WIDTH }}
        className="fixed z-[9999] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">{t('playlists')}</h2>
          <button
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent/10 hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-2 py-1.5">
                  <div className="h-8 w-8 shrink-0 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : playlists.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                <ListVideo className="h-7 w-7 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-muted-foreground">{t('noPlaylistsYet')}</p>
            </div>
          ) : (
            <div className="space-y-0.5 py-1">
              {playlists.map((playlist) => (
                <Link
                  key={playlist.id}
                  href={`/channel/playlists`}
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-accent/10">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/20 text-primary">
                    <ListVideo className="h-4 w-4" />
                  </div>
                  <span className="flex-1 truncate text-sm text-foreground">{playlist.title}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}

export function PlaylistsMenuBarItem({ collapsed }: { collapsed?: boolean }) {
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const tChannels = useTranslations('channels');
  const router = useRouter();
  const [isActive] = useActiveRouteChecker('/channel/playlists');
  const [isExpanded, setIsExpanded] = useState(true);
  const [visibleCount, setVisibleCount] = useState(3);
  const [anchorRect, setAnchorRect] = useState<{ top: number; left: number; bottom: number } | null>(null);
  const itemRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = usePlaylistsQuery();
  const playlists = data?.playlists ?? [];

  const onItemClick = useCallback(() => {
    router.push('/channel/playlists');
  }, [router]);

  const toggleExpanded = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setIsExpanded((prev) => !prev);
  }, []);

  const openModal = useCallback((e?: any) => {
    e?.stopPropagation?.();
    const rect = itemRef.current?.getBoundingClientRect();
    if (rect) {
      setAnchorRect({ top: rect.top, left: rect.right + 8, bottom: rect.bottom });
    }
  }, []);

  const closeModal = useCallback(() => setAnchorRect(null), []);

  const handleShowMore = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setVisibleCount((prev) => prev + 3);
  }, []);

  const handleShowLess = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setVisibleCount(3);
  }, []);

  const visiblePlaylists = playlists.slice(0, visibleCount);
  const hasMore = playlists.length > visibleCount;
  const showLessEnabled = visibleCount > 3;

  return (
    <>
      <div className="w-full" ref={itemRef}>
        <ButtonNaked
          aria-label={t('playlists')}
          title={collapsed ? t('playlists') : undefined}
          className={cn(
            'group relative inline-flex cursor-pointer items-center hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-0 md:mt-1 md:flex-none',
            collapsed
              ? 'h-12 w-12 justify-center rounded-full border border-transparent transition-colors duration-200 md:mx-auto'
              : 'h-14 w-full flex-row justify-center rounded-2xl px-3 md:justify-start',
            isActive ? 'border-primary/20' : '',
          )}
          onPress={collapsed ? openModal : onItemClick}>
          <div className={cn('relative', collapsed ? '' : 'md:mr-3')}>
            <ListVideo
              className={cn('h-5 w-5 transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')}
            />
          </div>

          <p
            className={cn(
              'text-sm transition-colors duration-200',
              collapsed ? 'hidden' : 'hidden md:block',
              isActive ? 'font-semibold text-primary' : 'text-muted-foreground',
            )}>
            {t('playlists')}
          </p>

          {/* Submenu Toggle Chevron */}
          {playlists.length > 0 && !collapsed && (
            <div
              role="button"
              tabIndex={0}
              onClick={toggleExpanded}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  toggleExpanded(e);
                }
              }}
              className="ml-auto hidden rounded p-1 hover:bg-accent/50 md:block"
              aria-label={tChannels('togglePlaylistsList')}>
              <ChevronDown
                className={cn('h-4 w-4 text-muted-foreground transition-transform', isExpanded && 'rotate-180')}
              />
            </div>
          )}
        </ButtonNaked>

        {/* Playlists List Dropdown */}
        {playlists.length > 0 && isExpanded && !collapsed && (
          <div className="mt-1 hidden space-y-1 pl-4 md:block">
            {visiblePlaylists.map((playlist) => (
              <Link
                key={playlist.id}
                href={`/channel/playlists`}
                className="group flex items-center gap-3 rounded-xl px-3 py-2 transition hover:bg-accent/5"
                title={playlist.title}>
                <ListVideo className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate text-xs text-muted-foreground transition group-hover:text-foreground">
                  {playlist.title}
                </span>
              </Link>
            ))}

            {/* Show More / Show Less Pagination buttons */}
            {hasMore && (
              <button
                onClick={handleShowMore}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-muted-foreground transition-all hover:bg-accent/5 hover:text-foreground">
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                <span>{tCommon('showMore')}</span>
              </button>
            )}

            {!hasMore && showLessEnabled && (
              <button
                onClick={handleShowLess}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-muted-foreground transition-all hover:bg-accent/5 hover:text-foreground">
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
                <span>{tCommon('showLess')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {anchorRect && <PlaylistsModal anchorRect={anchorRect} onClose={closeModal} />}
    </>
  );
}
