'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, BellRing, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AmanahButton, AmanahMenu, AmanahMenuItem } from '@/components/shared/amanah';

const iconActionButtonClass =
  '!h-8 !w-8 !min-h-8 !min-w-8 !gap-0 !rounded-lg !border-border/60 !p-0 !pb-0 !leading-none !text-muted-foreground [&>span]:inline-flex [&>span]:items-center [&>span]:justify-center';

export type PageNotifyLevel = 'all' | 'highlights' | 'off';

const OPTION_KEYS: { value: PageNotifyLevel; labelKey: 'notifyAll' | 'notifyHighlights' | 'notifyOff' }[] = [
  { value: 'all', labelKey: 'notifyAll' },
  { value: 'highlights', labelKey: 'notifyHighlights' },
  { value: 'off', labelKey: 'notifyOff' },
];

function storageKey(pageId: string) {
  return `amanah.pageNotify.${pageId}`;
}

function readLevel(pageId: string): PageNotifyLevel {
  if (typeof window === 'undefined') return 'all';
  const stored = window.localStorage.getItem(storageKey(pageId));
  if (stored === 'all' || stored === 'highlights' || stored === 'off') return stored;
  return 'all';
}

export function BusinessPageNotifyMenu({ pageId }: { pageId: string }) {
  const t = useTranslations('pages');
  const [menuOpen, setMenuOpen] = useState(false);
  const [level, setLevel] = useState<PageNotifyLevel>('all');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLevel(readLevel(pageId));
  }, [pageId]);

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

  const selectLevel = useCallback(
    (next: PageNotifyLevel) => {
      setLevel(next);
      window.localStorage.setItem(storageKey(pageId), next);
      setMenuOpen(false);
    },
    [pageId],
  );

  const Icon = level === 'off' ? BellOff : level === 'highlights' ? BellRing : Bell;

  return (
    <div ref={menuRef} className="relative shrink-0 self-center">
      <AmanahButton
        variant="outline"
        size="small"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label={t('notifySettings')}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        title={t('notifySettings')}
        className={iconActionButtonClass}>
        <Icon className="h-5 w-5" />
      </AmanahButton>

      {menuOpen && (
        <AmanahMenu fullWidth className="absolute right-0 top-full z-30 mt-2 min-w-[240px]">
          {OPTION_KEYS.map((option) => (
            <AmanahMenuItem
              key={option.value}
              selected={level === option.value}
              onClick={() => selectLevel(option.value)}
              trailing={
                level === option.value ? <Check className="h-4 w-4 text-[var(--amanah-primary)]" /> : undefined
              }
              className="!px-4 !py-2.5">
              {t(option.labelKey)}
            </AmanahMenuItem>
          ))}
        </AmanahMenu>
      )}
    </div>
  );
}
