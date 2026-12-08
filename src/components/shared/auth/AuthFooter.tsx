import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import AppStoreBadge from '@/vectors/AppStoreBadge.svg';
import GooglePlayBadge from '@/vectors/GooglePlayBadge.svg';

export async function AuthFooter() {
  const t = await getTranslations('auth');

  return (
    <>
      <div className="mt-auto shrink-0 pt-12">
        <div className="mb-7 flex justify-center gap-3">
          <Image src={GooglePlayBadge} alt="Get it on Google Play" width={184} height={55} className="h-11 w-auto" />
          <Image src={AppStoreBadge} alt="Download on the App Store" width={184} height={55} className="h-11 w-auto" />
        </div>
        <footer className="flex items-center justify-between gap-4 pb-7 text-sm">
          <Link
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[#5fa0fa] hover:underline">
            {t('termsAndConditions')}
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </Link>
          <p className="text-[#8e8e93]">{t('copyright')}</p>
        </footer>
      </div>

      {/* No help target yet (auth is public; /support is protected + static only).
      <button
        type="button"
        aria-label={t('openHelp')}
        className="fixed bottom-[18px] right-3 z-20 flex h-11 w-11 items-center justify-center rounded-full bg-[#5fa0fa] text-white shadow-sm transition-opacity hover:opacity-90">
        <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white text-sm font-medium leading-none">
          ?
        </span>
      </button>
      */}
    </>
  );
}
