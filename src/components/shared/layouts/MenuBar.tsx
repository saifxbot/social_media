'use client';

import { Feather, GridFeedCards, Search, TwoPeople, Shorts, Settings } from '@/svg_components';
import { ChevronLeft, ChevronRight, HelpCircle, Store, Megaphone, Menu, Newspaper, X } from 'lucide-react';
import Link from 'next/link';
import { LogoText } from '@/components/shared/misc';
import { cn } from '@/lib/cn';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { MenuBarItem } from './MenuBarItem';
import { ChannelsMenuBarItem } from './ChannelsMenuBarItem';
import { MobilePagesNavSection, PagesMenuBarItem } from './PagesMenuBarItem';
import { isRtlLocale } from '@/i18n/config';

export function MenuBar() {
  const t = useTranslations('nav');
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!mobileMenuRef.current?.contains(target) && !mobileMenuButtonRef.current?.contains(target)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    };

    // Capture outside taps even when a video player stops event propagation.
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    setCollapsed(localStorage.getItem('amanah-left-menu-collapsed') === 'true');
  }, []);
  const toggleCollapsed = useCallback(() => {
    setCollapsed((previous) => {
      const next = !previous;
      localStorage.setItem('amanah-left-menu-collapsed', String(next));
      return next;
    });
  }, []);

  // The mobile bottom bar reaches the feed through its Home tab.
  const feedItem = useMemo(() => ({ title: t('home'), Icon: GridFeedCards, route: '/feed', id: 'feed' }), [t]);
  // Desktop entry for the same page. The logo also links there, but users didn't find it
  // without an explicit item. `exact` keeps it unhighlighted on /feed/channels (Channels).
  const newsfeedItem = useMemo(
    () => ({ title: t('newsfeed'), Icon: Newspaper, route: '/feed', id: 'newsfeed', exact: true }),
    [t],
  );

  // Friends used to have its own entry here too. It's reachable from the profile's
  // Friends tab (and from "Suggested" on the feed sidebar), so it no longer needs a
  // permanent slot in the primary nav.
  const discoverItem = useMemo(() => ({ title: t('discover'), Icon: Search, route: '/discover', id: 'discover' }), [t]);
  const videosItem = useMemo(() => ({ title: t('videos'), Icon: Shorts, route: '/videos', id: 'videos' }), [t]);
  const channelsItem = useMemo(
    () => ({ title: t('channels'), Icon: TwoPeople, route: '/feed/channels', id: 'channels' }),
    [t],
  );
  const primaryItems = useMemo(
    () => [newsfeedItem, discoverItem, videosItem, channelsItem],
    [newsfeedItem, discoverItem, videosItem, channelsItem],
  );

  const marketplaceItem = useMemo(
    () => ({ title: t('marketplace'), Icon: Store, route: '/marketplace', id: 'marketplace' }),
    [t],
  );
  const adsManagerItem = useMemo(
    () => ({ title: t('adsManager'), Icon: Megaphone, route: '/ads-manager', id: 'adsManager' }),
    [t],
  );
  const secondaryItems = useMemo(() => [marketplaceItem, adsManagerItem], [marketplaceItem, adsManagerItem]);

  const bottomItems = useMemo(
    () => [
      { title: t('settings'), Icon: Settings, route: '/my-profile', id: 'settings' },
      { title: t('support'), Icon: HelpCircle, route: '/support', id: 'support' },
    ],
    [t],
  );

  const mobilePrimaryItems = [feedItem, discoverItem, videosItem, channelsItem];
  const mobileMenuTopItems = [marketplaceItem, adsManagerItem];
  const mobileMenuBottomItems = bottomItems;

  const renderMobileLink = ({
    title,
    Icon,
    route,
    id,
  }: {
    title: string;
    Icon: React.ComponentType<{ className?: string }>;
    route: string;
    id: string;
  }) => {
    const active = pathname === route || pathname?.startsWith(`${route}/`);
    return (
      <Link
        key={id}
        href={route}
        onClick={() => setMobileMenuOpen(false)}
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors',
          active
            ? 'bg-primary/10 text-primary'
            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
        )}>
        <Icon className="h-5 w-5 shrink-0" />
        <span className="truncate">{title}</span>
      </Link>
    );
  };

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-50 flex h-16 w-full max-w-full border-t border-border/50 bg-background/95 px-2 backdrop-blur-sm transition-[width,padding,background-color] duration-200 md:sticky md:inset-x-auto md:top-2 md:z-[2] md:my-2 md:h-[calc(100vh-16px)] md:flex-col md:items-start md:rounded-[15px] md:border md:border-border/50',
        '[[data-modal-open=true]_&]:max-md:!hidden',
        collapsed
          ? 'md:w-[76px] md:bg-[var(--amanah-surface)] md:px-3 md:py-5 md:shadow-[var(--amanah-shadow-1)]'
          : 'md:w-[260px] md:bg-card/50 md:px-2 md:py-4',
      )}>
      {/* Logo + collapse toggle share one header row so the toggle sits inside the panel */}
      <div
        className={cn(
          'mb-6 hidden w-full md:flex',
          collapsed ? 'flex-col items-center gap-3' : 'items-center justify-between gap-2 ps-2',
        )}>
        <Link
          href="/feed"
          title={t('home')}
          aria-label={t('home')}
          className={cn('flex min-w-0 items-center gap-2', collapsed && 'h-9 justify-center')}>
          <Feather className={cn('shrink-0 stroke-primary transition-all', collapsed ? 'h-7 w-7' : 'h-6 w-6')} />
          {!collapsed && <LogoText className="text-base" />}
        </Link>

        <button
          type="button"
          onClick={toggleCollapsed}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-[var(--amanah-hover)] hover:text-[var(--amanah-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]"
          aria-label={collapsed ? t('expandSidebar') : t('collapseSidebar')}
          aria-expanded={!collapsed}
          aria-controls="amanah-left-navigation">
          {(isRtl ? !collapsed : collapsed) ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </button>
      </div>

      <div
        id="amanah-left-navigation"
        className="slim-scrollbar hidden min-h-0 w-full md:block md:flex-1 md:overflow-y-auto md:overscroll-contain md:pb-3">
        <div className={collapsed ? 'space-y-2' : 'space-y-1'}>
          {primaryItems.map((item) => {
            if (item.id === 'channels') {
              return (
                <ChannelsMenuBarItem key={item.id} {...item} collapsed={collapsed}>
                  {item.title}
                </ChannelsMenuBarItem>
              );
            }
            return (
              <MenuBarItem key={item.id} {...item} collapsed={collapsed}>
                {item.title}
              </MenuBarItem>
            );
          })}
        </div>

        <div className={cn(collapsed ? 'space-y-2' : 'space-y-1')}>
          <PagesMenuBarItem collapsed={collapsed} />
          {secondaryItems.map((item) => (
            <MenuBarItem key={item.id} {...item} collapsed={collapsed}>
              {item.title}
            </MenuBarItem>
          ))}
        </div>
      </div>

      <div className="grid h-full min-w-0 flex-1 grid-cols-5 items-center gap-1 md:hidden">
        {mobilePrimaryItems.map((item) => (
          <MenuBarItem key={`mobile-${item.id}`} {...item} collapsed={false}>
            {item.title}
          </MenuBarItem>
        ))}
        <button
          ref={mobileMenuButtonRef}
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          aria-label={t('openMoreNavigation')}
          aria-expanded={mobileMenuOpen}
          className={cn(
            'flex h-12 w-full items-center justify-center rounded-full text-muted-foreground transition-colors',
            mobileMenuOpen && 'bg-[var(--amanah-surface)] text-primary shadow-[var(--amanah-shadow-nav-active)]',
          )}>
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          ref={mobileMenuRef}
          className="absolute bottom-[calc(100%+8px)] left-2 right-2 overflow-hidden rounded-2xl border border-border/60 bg-card p-3 text-card-foreground shadow-2xl md:hidden">
          <div className="mb-2 flex items-center justify-between px-2 py-1">
            <p className="text-sm font-semibold text-foreground">{t('more')}</p>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label={t('closeNavigationMenu')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1">
            {mobileMenuTopItems.map(renderMobileLink)}
            <MobilePagesNavSection onNavigate={() => setMobileMenuOpen(false)} />
            {mobileMenuBottomItems.map(renderMobileLink)}
          </div>
        </div>
      )}
    </div>
  );
}
