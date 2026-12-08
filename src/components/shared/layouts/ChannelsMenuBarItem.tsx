'use client';

import { cn } from '@/lib/cn';
import { usePathname, useRouter } from 'next/navigation';
import React, { SVGProps, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ButtonNaked } from '@/components/shared/ui/button';
import { ChevronDown, Compass, Star, Tv, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

/** Sub-navigation, in the order the sidebar shows it. */
function useChannelItems() {
  const t = useTranslations('nav');
  return [
    { title: t('subscribedChannels'), Icon: Star, route: '/feed/channels' },
    { title: t('discoverChannels'), Icon: Compass, route: '/channels' },
    { title: t('yourChannel'), Icon: Tv, route: '/channel' },
  ] as const;
}

function isChannelItemActive(pathname: string | null, route: string) {
  if (!pathname) return false;
  return pathname === route || pathname.startsWith(`${route}/`);
}

function ChannelsModal({
  anchorRect,
  onClose,
  pathname,
  title,
}: {
  anchorRect: { top: number; left: number; bottom: number };
  onClose: () => void;
  pathname: string | null;
  title: string;
}) {
  const items = useChannelItems();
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
  const maxTop = window.innerHeight - 320 - MARGIN;
  const top = Math.max(MARGIN, Math.min(anchorRect.top, maxTop));

  return createPortal(
    <>
      <div className="fixed inset-0 z-[9998]" onClick={onClose} />
      <div
        style={{ top, left, width: PANEL_WIDTH }}
        className="fixed z-[9999] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent/10 hover:text-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-0.5 px-4 py-3">
          {items.map(({ title: itemTitle, Icon, route }) => {
            const active = isChannelItemActive(pathname, route);
            return (
              <Link
                key={route}
                href={route}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors',
                  active ? 'bg-primary/15 text-primary' : 'text-foreground hover:bg-accent/10',
                )}>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <span className={cn('flex-1 truncate text-sm', active && 'font-semibold')}>{itemTitle}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </>,
    document.body,
  );
}

export function ChannelsMenuBarItem({
  Icon,
  route,
  collapsed,
  children,
}: {
  Icon: React.ComponentType<SVGProps<SVGSVGElement>>;
  route: string;
  collapsed?: boolean;
  children: React.ReactNode;
}) {
  const t = useTranslations('nav');
  const router = useRouter();
  const pathname = usePathname();
  const items = useChannelItems();
  // The section is active on any of its three pages.
  const isActive = items.some(({ route: itemRoute }) => isChannelItemActive(pathname, itemRoute));
  const [isExpanded, setIsExpanded] = useState(true);
  const [anchorRect, setAnchorRect] = useState<{ top: number; left: number; bottom: number } | null>(null);
  const itemRef = useRef<HTMLDivElement>(null);

  // Keep the submenu open when the user is already on one of its routes.
  useEffect(() => {
    if (isActive) setIsExpanded(true);
  }, [isActive, pathname]);

  const onItemClick = useCallback(() => {
    router.push(route);
  }, [route, router]);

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

  return (
    <>
      <div className="w-full" ref={itemRef}>
        <ButtonNaked
          aria-label={children as string}
          title={collapsed ? (children as string) : undefined}
          className={cn(
            'group relative inline-flex cursor-pointer items-center hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-0 md:mt-1 md:flex-none',
            collapsed
              ? 'h-12 w-10 justify-center rounded-full border border-transparent transition-colors duration-200 md:mx-auto'
              : 'h-12 w-full flex-row justify-center rounded-2xl px-0 md:justify-start md:px-4',
            isActive ? 'border-primary/20' : '',
          )}
          onPress={collapsed ? openModal : onItemClick}>
          <div className={cn('relative', collapsed ? '' : 'md:mr-3')}>
            <Icon
              className={cn('h-5 w-5 transition-colors', isActive ? 'stroke-primary' : 'stroke-muted-foreground')}
            />
          </div>

          <p
            className={cn(
              'text-sm transition-colors duration-200',
              collapsed ? 'hidden' : 'hidden md:block',
              isActive ? 'font-semibold text-primary' : 'text-muted-foreground',
            )}>
            {children}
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
              aria-label={t('toggleChannelsList')}
              aria-expanded={isExpanded}>
              <ChevronDown
                className={cn('h-4 w-4 text-muted-foreground transition-transform', isExpanded && 'rotate-180')}
              />
            </div>
          )}
        </ButtonNaked>

        {isExpanded && !collapsed && (
          <div className="mt-1 hidden space-y-1 pl-4 md:block">
            {items.map(({ title, Icon: ItemIcon, route: itemRoute }) => {
              const active = isChannelItemActive(pathname, itemRoute);
              return (
                <Link
                  key={itemRoute}
                  href={itemRoute}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'group flex items-center gap-3 rounded-xl px-3 py-2 transition',
                    active ? 'bg-primary/15 text-primary' : 'hover:bg-accent/5',
                  )}
                  title={title}>
                  <ItemIcon
                    className={cn('h-4 w-4 shrink-0 transition', active ? 'text-primary' : 'text-muted-foreground')}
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

      {anchorRect && (
        <ChannelsModal anchorRect={anchorRect} onClose={closeModal} pathname={pathname} title={children as string} />
      )}
    </>
  );
}
