'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AmanahIcon, AmanahInput } from '@/components/shared/amanah';

export function DiscoverSearch({ label }: { label?: string }) {
  const t = useTranslations('common');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const handleChange = useCallback(
    (search: string) => {
      const params = new URLSearchParams(searchParams);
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
    <div className="w-full">
      <AmanahInput
        type="text"
        defaultValue={searchParams?.get('search') ?? ''}
        onChange={(e) => handleChange(e.target.value)}
        placeholder={label ?? t('search')}
        leadingElement={
          <AmanahIcon size={20} className="text-[var(--amanah-text-muted)]">
            <Search />
          </AmanahIcon>
        }
        className="h-10 rounded-full border-none bg-[var(--amanah-surface-raised)] text-sm"
      />
    </div>
  );
}
