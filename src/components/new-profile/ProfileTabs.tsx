'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';

export type Tab = 'home' | 'about' | 'subscriptions' | 'friends' | 'my-channel' | 'channel-analytics';

interface TabItem {
  title: string;
  segment: string | null;
}

/** The three surfaces every profile-family page belongs under, in the order a
 * visitor moves through them: their profile, their channel, then its analytics. */
const MAIN_SEGMENTS = ['home', 'my-channel', 'channel-analytics'] as const;
type MainSegment = (typeof MAIN_SEGMENTS)[number];

/** Secondary segments nested under the "home" main tab. */
const PROFILE_SEGMENTS = new Set(['about', 'subscriptions', 'friends']);

export default function ProfileTabs({
  isOwnProfile = true,
  hasChannel = false,
  channelHandle = null,
  canViewSubscriptions = true,
}: {
  isOwnProfile?: boolean;
  hasChannel?: boolean;
  channelHandle?: string | null;
  canViewSubscriptions?: boolean;
}) {
  const tNav = useTranslations('nav');
  const tCommon = useTranslations('common');
  const tProfileMenu = useTranslations('profileMenu');

  const pathname = usePathname();
  const pathParts = pathname.split('/').filter(Boolean);
  const username = pathParts[0];
  const currentSegment = pathParts.length > 1 ? pathParts[1] : null;

  // Which main tab the current page belongs under — every profile sub-page
  // (about/subscriptions/friends) rolls up under "home" so it stays highlighted.
  const activeMain: MainSegment = PROFILE_SEGMENTS.has(currentSegment ?? '')
    ? 'home'
    : currentSegment === 'my-channel' || currentSegment === 'channel-analytics'
    ? (currentSegment as MainSegment)
    : 'home';

  const showChannelTab = isOwnProfile || hasChannel;
  const showAnalyticsTab = isOwnProfile;

  const allTabs: { key: MainSegment; title: string; href: string }[] = [
    { key: 'home', title: isOwnProfile ? tProfileMenu('myProfile') : tNav('home'), href: `/${username}` },
    ...(showChannelTab
      ? [
          {
            key: 'my-channel' as const,
            title: isOwnProfile ? tProfileMenu('myChannel') : tCommon('channel'),
            href: !isOwnProfile && channelHandle ? `/channels/${channelHandle}` : `/${username}/my-channel`,
          },
        ]
      : []),
    ...(showAnalyticsTab
      ? [
          {
            key: 'channel-analytics' as const,
            title: tProfileMenu('channelAnalytics'),
            href: `/${username}/channel-analytics`,
          },
        ]
      : []),
  ];

  // On the channel pages the "My Profile" tab is left out; it stays on the profile pages themselves.
  const mainTabs = activeMain === 'home' ? allTabs : allTabs.filter((tab) => tab.key !== 'home');

  // Secondary tabs only exist under the "home" main tab, and change with it —
  // My Channel / Channel Analytics have no secondary row here (their own
  // content, such as the channel's Videos/Playlists tabs, lives inside the page).
  const secondaryTabs: TabItem[] =
    activeMain === 'home'
      ? [
          { title: tNav('home'), segment: null },
          { title: tCommon('about'), segment: 'about' },
          ...(canViewSubscriptions ? [{ title: tNav('subscriptions'), segment: 'subscriptions' }] : []),
          { title: tNav('friends'), segment: 'friends' },
        ]
      : [];

  return (
    <div className="w-full">
      {/* Main tabs: Profile -> Channel -> Analytics */}
      <div className="flex w-full items-center gap-1 overflow-x-auto rounded-full bg-[var(--amanah-surface-raised)] p-1">
        {mainTabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={activeMain === tab.key ? 'page' : undefined}
            className={cn(
              'flex-1 whitespace-nowrap rounded-full px-4 py-2 text-center text-sm font-semibold transition-colors',
              activeMain === tab.key
                ? 'bg-[var(--amanah-primary)] text-white shadow-sm'
                : 'text-[var(--amanah-text-muted)] hover:text-[var(--amanah-text)]',
            )}>
            {tab.title}
          </Link>
        ))}
      </div>

      {/* Secondary tabs — only shown while a "home" sub-page is active */}
      {secondaryTabs.length > 0 && (
        <div className="mt-2 flex w-full overflow-x-auto border-b border-[var(--amanah-border)]">
          {secondaryTabs.map((tab) => {
            const isActive = currentSegment === tab.segment;
            const href = tab.segment ? `/${username}/${tab.segment}` : `/${username}`;
            return (
              <Link
                key={tab.title}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'whitespace-nowrap border-b-2 px-6 py-3 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-[var(--amanah-primary)] font-semibold text-[var(--amanah-primary)]'
                    : 'border-transparent text-[var(--amanah-text-muted)] hover:border-[var(--amanah-border)] hover:text-[var(--amanah-text)]',
                )}>
                {tab.title}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
