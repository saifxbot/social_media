import './globals.css';
import { Noto_Nastaliq_Urdu, Poppins } from 'next/font/google';
import { cn } from '@/lib/cn';
import { Providers } from '@/components/shared/misc';
import { auth } from '@/auth';
import React, { Suspense } from 'react';
import { NavigationTracker } from '@/components/NavigationTracker';
import { PageLoadVitals } from '@/components/PageLoadVitals';
import { TieredMediaWatcher } from '@/components/TieredMediaWatcher';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { getLocaleDirection } from '@/i18n/config';

// Force dynamic rendering since we use auth() and headers()
export const dynamic = 'force-dynamic';

const poppins = Poppins({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

/**
 * Urdu — Nastaliq / Perso-Arabic script (Pakistan, India, GCC), RTL.
 * Matches localization strategy typography recommendation (Noto Nastaliq Urdu).
 */
const notoNastaliqUrdu = Noto_Nastaliq_Urdu({
  weight: ['400', '500', '600', '700'],
  subsets: ['arabic'],
  variable: '--font-urdu-nastaliq',
  // Only applied when locale is 'ur'; preloading it costs every other user ~239 KB.
  preload: false,
});

export const metadata = {
  title: 'Amanah',
  description: 'Amanah - Your one-stop social world. A social media platform built with Next.js.',
};

// Prevent theme flash before hydration
const themeScript = `
  (function() {
    try {
      var theme = localStorage.getItem('theme') || 'system';
      var isDark = theme === 'dark' || 
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.documentElement.style.colorScheme = 'dark';
      } else {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.colorScheme = 'light';
      }
    } catch (e) {}
  })();
`;

export default async function Layout({ children }: { children: React.ReactNode }) {
  const host = (await headers()).get('host') || '';
  const isAdmin = host.startsWith('admin.');

  // If request is for the admin subdomain, bypass the social providers and font configurations
  if (isAdmin) {
    const headersList = await headers();
    void headersList.get('x-nonce');
    // Admin UI is dark-only; without `dark`, globals.css autofill rules use light text
    // colors and login fields become unreadable (dark text on dark inputs).
    return (
      <html lang="en" className="dark" style={{ colorScheme: 'dark' }} suppressHydrationWarning>
        <body className={poppins.className} suppressHydrationWarning>
          <PageLoadVitals />
          {children}
        </body>
      </html>
    );
  }

  let session = null;
  try {
    if (typeof auth === 'function') {
      session = await auth();
    }
  } catch (error) {
    console.error('Auth error in root layout:', error);
  }

  // Handle password change redirect for social app
  const pathname = (await headers()).get('x-pathname') || '';
  if (session?.user?.mustChangePassword && pathname !== '/change-password') {
    redirect('/change-password');
  }

  const safeSession = session ? JSON.parse(JSON.stringify(session)) : null;
  const userId = session?.user?.id ?? null;
  const locale = await getLocale();
  const messages = await getMessages();
  const direction = getLocaleDirection(locale);

  const bodyFont = locale === 'ur' ? notoNastaliqUrdu.className : poppins.className;

  return (
    <html lang={locale} dir={direction} className="overflow-y-scroll" suppressHydrationWarning>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body
        className={cn('bg-background text-foreground', bodyFont, locale === 'ur' && notoNastaliqUrdu.variable)}
        suppressHydrationWarning>
        <PageLoadVitals />
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers session={safeSession}>
            <Suspense fallback={null}>
              <NavigationTracker userId={userId} />
            </Suspense>
            <TieredMediaWatcher />

            {children}
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
