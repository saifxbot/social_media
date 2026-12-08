'use client';

import React, { useCallback, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { LOCALE_COOKIE, localeMeta, locales } from '@/i18n/config';

interface LanguageDropdownProps {
  value?: string;
  onChange?: (value: string) => void;
}

const LanguageDropdown: React.FC<LanguageDropdownProps> = ({ value, onChange }) => {
  const t = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const current = value ?? locale;

  const handleChange = useCallback(
    (next: string) => {
      onChange?.(next);
      document.cookie = `${LOCALE_COOKIE}=${next};path=/;max-age=${60 * 60 * 24 * 365};samesite=lax`;
      startTransition(() => {
        router.refresh();
      });
    },
    [onChange, router],
  );

  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium text-[var(--amanah-text)]">{t('language')}</span>
      <select
        value={current}
        disabled={isPending}
        onChange={(e) => handleChange(e.target.value)}
        aria-label={t('language')}
        className="w-full cursor-pointer rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-gray-700 outline-none [color-scheme:light] focus:border-transparent focus:ring-2 focus:ring-blue-500 disabled:opacity-60 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:[color-scheme:dark]">
        {locales.map((lang) => (
          <option key={lang} value={lang}>
            {localeMeta[lang].nativeLabel}
          </option>
        ))}
      </select>
    </label>
  );
};

export default LanguageDropdown;
