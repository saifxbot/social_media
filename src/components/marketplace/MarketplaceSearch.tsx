'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Search } from 'lucide-react';
import { AmanahInput } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

export function MarketplaceSearch() {
  const t = useTranslations('marketplace');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const handleChange = useCallback(
    (search: string) => {
      const params = new URLSearchParams(searchParams?.toString());
      if (search === '') {
        params.delete('search');
      } else {
        params.set('search', search);
        // Only the browse feed can show results, so searching from the inbox or the
        // offers list has to return there rather than silently doing nothing.
        params.delete('tab');
        params.delete('chat');
        params.delete('side');
      }

      const base = pathname ?? '/marketplace';
      const query = params.toString();
      router.push(query ? `${base}?${query}` : base, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return (
    <div className="w-full max-w-[500px]">
      <AmanahInput
        type="search"
        // Uncontrolled: the URL is rewritten on every keystroke, and re-feeding that back
        // in as `value` fights the caret whenever the router lands a render mid-word.
        defaultValue={searchParams?.get('search') ?? ''}
        onChange={(e) => handleChange(e.target.value)}
        aria-label={t('searchAria')}
        leadingElement={<Search className="pointer-events-none h-4 w-4 text-muted-foreground" />}
        className="h-10 min-h-10 rounded-full border-border bg-muted/50 text-sm text-foreground placeholder:text-muted-foreground hover:bg-muted focus:border-primary focus:bg-background"
        placeholder={t('searchAria')}
      />
    </div>
  );
}