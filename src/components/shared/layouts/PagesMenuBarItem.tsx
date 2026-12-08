'use client';

import { useActiveRouteChecker } from '@/hooks/useActiveRouteChecker';
import { cn } from '@/lib/cn';
import { usePathname, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ButtonNaked } from '@/components/shared/ui/button';
import { BookOpen, ChevronDown, Compass, Star, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

function usePageItems() {
  const t = useTranslations('nav');
  return [
    { title: t('followedPages'), Icon: Star, route: '/pages/followed' },
    { title: t('discoverPages'), Icon: Compass, route: '/pages/discover' },
    { title: t('yourPages'), Icon: BookOpen, route: '/pages/your-pages' },
  ] as const;
}

function isPageItemActive(pathname: string | null, route: string) {
  if (!pathname) return false;
  return pathname === route || pathname.startsWith(`${route}/`);
}

/** Expandable Pages sub-nav for the mobile More sheet. */
export function MobilePagesNavSection({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const pageItems = usePageItems();
  const onPagesRoute = Boolean(pathname?.startsWith('/pages'));
  const [expanded, setExpanded] = useState(onPagesRoute);

  useEffect(() => {
    if (onPagesRoute) setExpanded(true);
  }, [onPagesRoute, pathname]);

  return (
    <div className="grid grid-cols-1 gap-1">
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        aria-label={t('togglePagesList')}
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors',
          onPagesRoute
            ? 'bg-primary/10 text-primary'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}>
        <BookOpen className="h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-start">{t('pages')}</span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 transition-transform', expanded && 'rotate-180')}
        />
      </button>
      {expanded &&
        pageItems.map(({ title, Icon, route }) => {
          const active = isPageItemActive(pathname, route);
          return (
            <Link
              key={route}
              href={route}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-w-0 items-center gap-3 rounded-xl py-2.5 pe-3 ps-10 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{title}</span>
            </Link>
          );
        })}
    </div>
  );
}

function PagesPanelContent({
  onNavigate,
  pathname,
}: {
  onNavigate?: () => void;
  pathname: string | null;
}) {
  const pageItems = usePageItems();
  return (
    <div className="space-y-0.5 py-1">
      {pageItems.map(({ title, Icon, route }) => {
        const active = isPageItemActive(pathname, route);
        return (
          <Link
            key={route}
            href={route}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors',
              active
                ? 'bg-primary/15 text-primary'
                : 'text-foreground hover:bg-accent/10',
            )}
            title={title}>
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                active ? 'bg-primary/20 text-primary' : 'bg-primary/15 text-primary',
              )}>
              <Icon className="h-4 w-4" />
            </div>
            <span className={cn('flex-1 truncate text-sm', active && 'font-semibold')}>{title}</span>
          </Link>
        );
      })}
    </div>
  );
}

function PagesModal({
  anchorRect,
  onClose,
  pathname,
}: {
  anchorRect: { top: number; left: number; bottom: number };
  onClose: () => void;
  pathname: string | null;
}) {
  const t = useTranslations('nav');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
      <div className="fixed inset-0 z-[9998]" onClick={onClose} />

      <div
        style={{ top, left, width: PANEL_WIDTH }}
        className="fixed z-[9999] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">{t('pages')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent/10 hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
          <PagesPanelContent onNavigate={onClose} pathname={pathname} />
        </div>
      </div>
    </>,
    document.body,
  );
}

export function PagesMenuBarItem({ collapsed }: { collapsed?: boolean }) {
  const t = useTranslations('nav');
  const pageItems = usePageItems();
  const router = useRouter();
  const pathname = usePathname();
  const [isActive] = useActiveRouteChecker('/pages');
  const [isExpanded, setIsExpanded] = useState(false);
  const [anchorRect, setAnchorRect] = useState<{ top: number; left: number; bottom: number } | null>(null);
  const itemRef = useRef<HTMLDivElement>(null);

  // Keep the submenu open when the user is already on a Pages route.
  useEffect(() => {
    if (isActive) setIsExpanded(true);
  }, [isActive, pathname]);

  const onItemClick = useCallback(() => {
    router.push('/pages/followed');
  }, [router]);

  const toggleExpanded = useCallback((e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setIsExpanded((prev) => !prev);
  }, []);

  const openModal = useCallback((e?: React.MouseEvent | React.SyntheticEvent) => {
    e?.stopPropagation?.();
    const rect = itemRef.current?.getBoundingClientRect();
    if (rect) {
      setAnchorRect({ top: rect.top, left: rect.right + 8, bottom: rect.bottom });
    }
  }, []);

  const closeModal = useCallback(() => setAnchorRect(null), []);

  return (
    <>
      <div className="w-full" ref={itemRef}>
        <ButtonNaked
          aria-label={t('pages')}
          title={collapsed ? t('pages') : undefined}
          className={cn(
            'group relative inline-flex cursor-pointer items-center hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-0 md:mt-1 md:flex-none',
            collapsed
              ? 'h-12 w-10 justify-center rounded-full border border-transparent transition-colors duration-200 md:mx-auto'
              : 'h-12 w-full flex-row justify-center rounded-2xl px-0 md:justify-start md:px-4',
            isActive ? 'border-primary/20 bg-accent/10' : '',
          )}
          onPress={collapsed ? openModal : onItemClick}>
          <div className={cn('relative', collapsed ? '' : 'md:mr-3')}>
            <BookOpen
              className={cn('h-5 w-5 transition-colors', isActive ? 'text-primary' : 'text-muted-foreground')}
            />
          </div>

          <p
            className={cn(
              'text-sm transition-colors duration-200',
              collapsed ? 'hidden' : 'hidden md:block',
              isActive ? 'font-semibold text-primary' : 'text-muted-foreground',
            )}>
            {t('pages')}
          </p>

          {!collapsed && (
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
              aria-label={t('togglePagesList')}
              aria-expanded={isExpanded}>
              <ChevronDown
                className={cn('h-4 w-4 text-muted-foreground transition-transform', isExpanded && 'rotate-180')}
              />
            </div>
          )}
        </ButtonNaked>

        {isExpanded && !collapsed && (
          <div className="mt-1 hidden space-y-1 pl-4 md:block">
            {pageItems.map(({ title, Icon, route }) => {
              const active = isPageItemActive(pathname, route);
              return (
                <Link
                  key={route}
                  href={route}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group flex items-center gap-3 rounded-xl px-3 py-2 transition',
                    active ? 'bg-primary/15 text-primary' : 'hover:bg-accent/5',
                  )}
                  title={title}>
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0 transition',
                      active ? 'text-primary' : 'text-muted-foreground',
                    )}
                  />
                  <span
                    className={cn(
                      'truncate text-xs transition',
                      active ? 'font-semibold text-primary' : 'text-muted-foreground group-hover:text-foreground',
                    )}>
                    {title}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {anchorRect && <PagesModal anchorRect={anchorRect} onClose={closeModal} pathname={pathname} />}
    </>
  );
}
