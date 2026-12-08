'use client';

import React, { useCallback } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AmanahInput } from '@/components/shared/amanah';

export function FriendsSearchInput({ placeholder }: { placeholder?: string }) {
  const t = useTranslations('friends');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const handleChange = useCallback(
    (search: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? '');
      if (search === '') {
        params.delete('search');
      } else {
        params.set('search', search);
      }

      const url = `${pathname}?${params.toString()}`;
      router.push(url, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return (
    <AmanahInput
      type="text"
      defaultValue={searchParams?.get('search') ?? ''}
      onChange={(e) => handleChange(e.target.value)}
      leadingElement={<Search className="h-4 w-4" />}
      className="min-h-10 rounded-full"
      placeholder={placeholder ?? t('searchPlaceholder')}
    />
  );
}
