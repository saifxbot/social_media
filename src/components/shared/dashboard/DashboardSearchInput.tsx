'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AmanahButton, AmanahInput } from '@/components/shared/amanah';

export function DashboardSearchInput() {
  const t = useTranslations('feed');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  const initialSearch = searchParams?.get('search') || '';
  const [value, setValue] = useState(initialSearch);

  // Keep local state in sync with URL when it changes externally
  useEffect(() => {
    setValue(searchParams?.get('search') || '');
  }, [searchParams]);

  const updateUrl = useCallback(
    (searchVal: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? '');
      if (searchVal === '') {
        params.delete('search');
        params.delete('tab');
        params.delete('videoType');
        params.delete('duration');
        params.delete('uploadDate');
        params.delete('sort');
      } else {
        params.set('search', searchVal);
        if (!params.has('tab')) {
          params.set('tab', 'videos');
        }
      }

      const url = `${pathname}?${params.toString()}`;
      startTransition(() => {
        router.push(url, { scroll: false });
      });
    },
    [pathname, router, searchParams],
  );

  // Debounced URL updates as user types
  useEffect(() => {
    const timer = setTimeout(() => {
      if (value !== (searchParams?.get('search') || '')) {
        updateUrl(value);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [value, searchParams, updateUrl]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      updateUrl(value);
    }
  };

  const handleClear = () => {
    setValue('');
    updateUrl('');
  };

  return (
    <AmanahInput
      type="search"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder={t('searchPlaceholder')}
      leadingElement={<Search className="h-4 w-4" />}
      trailingElement={
        value ? (
          <AmanahButton
            variant="ghost"
            size="small"
            onClick={handleClear}
            aria-label={t('clearSearch')}
            className="min-h-7 px-1.5">
            <X className="h-4 w-4" />
            <span className="sr-only">{t('clear')}</span>
          </AmanahButton>
        ) : undefined
      }
      className="min-h-10 rounded-full"
    />
  );
}
