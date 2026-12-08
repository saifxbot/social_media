'use client';

import { useSessionUserData } from '@/hooks/useSessionUserData';
import { BarChart2, Check, ChevronRight, Globe, LogOut, PlaySquare, User } from 'lucide-react';
import { signOut } from 'next-auth/react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { trackEvent, flushEvents } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';
import { AmanahAvatar } from '@/components/shared/amanah';
import { isLocale, isRtlLocale, LOCALE_COOKIE, localeMeta, locales } from '@/i18n/config';

interface DropdownItem {
  label: string;
  href?: string;
  icon: React.ReactNode;
  isSignOut?: boolean;
}

export function ProfileIconDropdown() {
  const t = useTranslations('profileMenu');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const isRtl = isRtlLocale(locale);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [user] = useSessionUserData();
  const username = user?.username;
  const pathname = usePathname() ?? '';

  const [open, setOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleOutside = useCallback(
    (e: MouseEvent) => {
      if (open && dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
        setLanguageOpen(false);
      }
    },
    [open],
  );

  useEffect(() => {
    if (!open) return undefined;
    document.addEventListener('mousedown', handleOutside);
    return (): void => {
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [open, handleOutside]);

  useEffect(() => {
    if (!open) setLanguageOpen(false);
  }, [open]);

  const menuItems: DropdownItem[] = username
    ? [
        {
          label: t('myProfile'),
          href: `/${username}`,
          icon: <User className="h-4 w-4 text-muted-foreground" />,
        },
        {
          label: t('myChannel'),
          href: `/${username}/my-channel`,
          icon: <PlaySquare className="h-4 w-4 text-muted-foreground" />,
        },
        {
          label: t('channelAnalytics'),
          href: `/${username}/channel-analytics`,
          icon: <BarChart2 className="h-4 w-4 text-muted-foreground" />,
        },
      ]
    : [
        {
          label: t('editProfile'),
          href: '/edit-profile',
          icon: <User className="h-4 w-4 text-muted-foreground" />,
        },
      ];

  function isActive(href: string): boolean {
    if (username && href === `/${username}`) {
      return pathname === `/${username}` || pathname.startsWith(`/${username}/`);
    }
    return pathname.startsWith(href);
  }

  const toggleOpen = useCallback(() => setOpen((o) => !o), []);
  const closeDropdown = useCallback(() => {
    setOpen(false);
    setLanguageOpen(false);
  }, []);

  const handleSignOut = useCallback(() => {
    setOpen(false);
    setLanguageOpen(false);
    trackEvent({ event_name: EVENTS.ACCOUNT_SIGNED_OUT });
    flushEvents();
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    signOut({ callbackUrl: `${origin}/login`, redirect: true });
  }, []);

  const handleLanguageChange = useCallback(
    (next: string) => {
      document.cookie = `${LOCALE_COOKIE}=${next};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`;
      setLanguageOpen(false);
      startTransition(() => {
        router.refresh();
      });
    },
    [router],
  );

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        className="relative flex h-10 w-10 shrink-0 items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        aria-haspopup="true"
        aria-expanded={open}>
        <AmanahAvatar
          src={user?.profilePhoto}
          name={user?.name ?? username ?? t('profileAlt')}
          alt=""
          className="h-10 w-10 overflow-hidden bg-[var(--amanah-surface-raised)]"
        />
      </button>

      {open && (
        <div
          className={`absolute top-[calc(100%+10px)] z-[100] w-56 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl ${
            isRtl ? 'left-0' : 'right-0'
          }`}>
          <ul className="py-1">
            {menuItems.map((item) => {
              const active = isActive(item.href!);
              return (
                <li key={item.label}>
                  <Link
                    href={item.href!}
                    onClick={closeDropdown}
                    className={`flex items-center justify-between px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted ${
                      active ? 'bg-primary/10' : 'bg-popover'
                    }`}>
                    <span className="flex items-center gap-2.5">
                      {item.icon}
                      {item.label}
                    </span>
                    {active && <Check className="h-4 w-4 text-primary" strokeWidth={2.5} />}
                  </Link>
                </li>
              );
            })}

            <li>
              <button
                type="button"
                onClick={() => setLanguageOpen((prev) => !prev)}
                aria-expanded={languageOpen}
                disabled={isPending}
                className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60">
                <span className="flex items-center gap-2.5">
                  <Globe className="h-4 w-4 text-muted-foreground" />
                  {tCommon('language')}
                </span>
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {localeMeta[isLocale(locale) ? locale : 'en'].nativeLabel}
                  <ChevronRight
                    className={`h-4 w-4 transition-transform ${languageOpen ? 'rotate-90' : ''}`}
                  />
                </span>
              </button>

              {languageOpen && (
                <ul className="border-t border-border bg-muted/30 py-1">
                  {locales.map((lang) => {
                    const selected = locale === lang;
                    return (
                      <li key={lang}>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleLanguageChange(lang)}
                          className={`flex w-full items-center justify-between px-4 py-2.5 pl-11 text-sm transition-colors hover:bg-muted disabled:opacity-60 ${
                            selected ? 'font-semibold text-primary' : 'text-foreground'
                          }`}>
                          {localeMeta[lang].nativeLabel}
                          {selected && <Check className="h-4 w-4 text-primary" strokeWidth={2.5} />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          </ul>

          <div className="mx-4 border-t border-border" />

          <div className="py-1">
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-500 transition-colors hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/60">
              <LogOut className="h-4 w-4" />
              {t('signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
