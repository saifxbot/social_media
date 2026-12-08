'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

const TABS = [
  { titleKey: 'tabAccount', segment: 'account' },
  { titleKey: 'tabNotifications', segment: 'notifications' },
  { titleKey: 'tabPrivacy', segment: 'privacy' },
  { titleKey: 'tabPlaylists', segment: 'playlists' },
  { titleKey: 'tabWatchLater', segment: 'watch-later' },
  { titleKey: 'tabWatchHistory', segment: 'watch-history' },
  { titleKey: 'tabLikedVideos', segment: 'liked-videos' },
  { titleKey: 'tabCommentedVideos', segment: 'commented-videos' },
] as const;

interface MyProfileSettingsTabsProps {
  /** Override the base path used to build hrefs (default: /my-profile) */
  basePath?: string;
  /** Force a specific tab to be active regardless of pathname */
  activeSegment?: string;
  /** Override the href for the account tab (e.g. /edit-profile) */
  accountHref?: string;
}

export default function MyProfileSettingsTabs({
  basePath = '/my-profile',
  activeSegment,
  accountHref,
}: MyProfileSettingsTabsProps = {}) {
  const t = useTranslations('settings');
  const pathname = usePathname();

  // /edit-profile is the account tab for the setup flow
  const isEditProfile = pathname === '/edit-profile';

  const currentSegment =
    activeSegment ??
    (isEditProfile ? 'account' : pathname.replace(basePath, '').split('/').filter(Boolean)[0] ?? 'account');

  const resolvedAccountHref = accountHref ?? (isEditProfile ? '/edit-profile' : `${basePath}/account`);

  return (
    <div className="scrollbar-hide flex w-full snap-x snap-mandatory flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain pb-2 touch-pan-x">
      {TABS.map((tab) => {
        const href = tab.segment === 'account' ? resolvedAccountHref : `${basePath}/${tab.segment}`;
        const isActive = currentSegment === tab.segment;

        const tabClass =
          'shrink-0 snap-start whitespace-nowrap rounded-full px-5 py-2.5 text-center text-xs font-semibold uppercase tracking-wider transition-all duration-200 md:px-7 ';
        const activeClass = isActive
          ? 'bg-[var(--amanah-primary)] text-[var(--amanah-on-primary)] shadow-sm'
          : 'bg-[var(--amanah-surface-raised)] text-[var(--amanah-text-muted)] hover:bg-[var(--amanah-surface-raised)]/80 hover:text-[var(--amanah-text)]';
        return (
          <Link key={tab.titleKey} href={href} className={tabClass + activeClass}>
            {t(tab.titleKey)}
          </Link>
        );
      })}
    </div>
  );
}
