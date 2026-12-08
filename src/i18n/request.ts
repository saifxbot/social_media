import { getRequestConfig } from 'next-intl/server';
import { cookies, headers } from 'next/headers';
import { defaultLocale, LOCALE_COOKIE, type Locale } from './config';
import { resolveLocale } from './locale';

async function loadMessages(locale: Locale) {
  try {
    return (await import(`../locales/${locale}.json`)).default;
  } catch {
    return (await import(`../locales/${defaultLocale}.json`)).default;
  }
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const headerStore = await headers();

  const locale = resolveLocale(
    cookieStore.get(LOCALE_COOKIE)?.value,
    headerStore.get('accept-language'),
  );

  return {
    locale,
    messages: await loadMessages(locale),
  };
});
