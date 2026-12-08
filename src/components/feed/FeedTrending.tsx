'use client';

import { cn } from '@/lib/cn';
import { ForwardArrow } from '@/svg_components';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

const trendingTopics = [
  { tag: 'Ramadan2024', posts: '12.5K', trend: 'up' },
  { tag: 'QuranReflections', posts: '8.2K', trend: 'up' },
  { tag: 'IslamicReminders', posts: '6.1K', trend: 'stable' },
  { tag: 'Dua', posts: '4.8K', trend: 'up' },
  { tag: 'HadithOfTheDay', posts: '3.2K', trend: 'stable' },
];

const suggestedAccounts = [
  {
    name: 'Islamic Wisdom',
    handle: '@islamicwisdom',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=wisdom',
    verified: true,
  },
  {
    name: 'Quran Daily',
    handle: '@qurandaily',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=quran',
    verified: true,
  },
  {
    name: 'Muslim Youth',
    handle: '@muslimyouth',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=youth',
    verified: false,
  },
];

// Trending up icon as inline SVG
function TrendingUpIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

// Hash icon as inline SVG
function HashIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round">
      <line x1="4" y1="9" x2="20" y2="9" />
      <line x1="4" y1="15" x2="20" y2="15" />
      <line x1="10" y1="3" x2="8" y2="21" />
      <line x1="16" y1="3" x2="14" y2="21" />
    </svg>
  );
}

// Flame icon as inline SVG
function FlameIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C12 2 7 7 7 12C7 15.866 9.13401 19 12 19C14.866 19 17 15.866 17 12C17 7 12 2 12 2ZM12 17C10.3431 17 9 15.2091 9 13C9 10.7909 12 6 12 6C12 6 15 10.7909 15 13C15 15.2091 13.6569 17 12 17Z" />
    </svg>
  );
}

export function FeedTrending() {
  const t = useTranslations('feed');
  const tCommon = useTranslations('common');
  return (
    <div className="space-y-4">
      {/* Trending Topics Card */}
      <div className="overflow-hidden rounded-2xl border border-border/50 bg-card/50 backdrop-blur-sm">
        <div className="flex items-center gap-2 border-b border-border/50 px-4 py-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-500 to-red-500">
            <FlameIcon className="h-4 w-4 text-white" />
          </div>
          <h3 className="font-semibold text-foreground">Trending Topics</h3>
        </div>

        <div className="divide-y divide-border/50">
          {trendingTopics.map((topic, index) => (
            <Link
              key={topic.tag}
              href={`/discover?tag=${topic.tag}`}
              className="group flex items-center justify-between px-4 py-3 transition-colors hover:bg-accent/50">
              <div className="flex items-center gap-3">
                <span className="w-4 text-sm font-bold text-muted-foreground">{index + 1}</span>
                <div>
                  <div className="flex items-center gap-1">
                    <HashIcon className="h-4 w-4 text-primary" />
                    <span className="font-medium text-foreground transition-colors group-hover:text-primary">
                      {topic.tag}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">{topic.posts} posts</span>
                </div>
              </div>
              {topic.trend === 'up' && <TrendingUpIcon className="h-4 w-4 text-emerald-500" />}
            </Link>
          ))}
        </div>

        <Link
          href="/discover"
          className="flex items-center justify-center gap-2 border-t border-border/50 px-4 py-3 text-sm font-medium text-primary transition-colors hover:bg-accent/50">
          {tCommon('showMore')}
          <ForwardArrow className="h-4 w-4" />
        </Link>
      </div>

      {/* Suggested Accounts Card */}
      <div className="overflow-hidden rounded-2xl border border-border/50 bg-card/50 backdrop-blur-sm">
        <div className="border-b border-border/50 px-4 py-3">
          <h3 className="font-semibold text-foreground">{t('suggested')}</h3>
        </div>

        <div className="divide-y divide-border/50">
          {suggestedAccounts.map((account) => (
            <Link
              key={account.handle}
              href={`/${account.handle.slice(1)}`}
              className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={account.avatar} alt={account.name} className="h-10 w-10 rounded-full ring-2 ring-border" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <span className="truncate font-medium text-foreground transition-colors group-hover:text-primary">
                    {account.name}
                  </span>
                  {account.verified && (
                    <svg className="h-4 w-4 flex-shrink-0 text-primary" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                    </svg>
                  )}
                </div>
                <span className="block truncate text-sm text-muted-foreground">{account.handle}</span>
              </div>
              <button className="flex-shrink-0 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90">
                {tCommon('follow')}
              </button>
            </Link>
          ))}
        </div>

        <Link
          href="/discover"
          className="flex items-center justify-center gap-2 border-t border-border/50 px-4 py-3 text-sm font-medium text-primary transition-colors hover:bg-accent/50">
          {t('seeAll')}
          <ForwardArrow className="h-4 w-4" />
        </Link>
      </div>

      {/* Islamic Quote Card */}
      <div className="overflow-hidden rounded-2xl border border-border/50 bg-gradient-to-br from-primary/10 via-emerald-500/10 to-teal-500/10 p-4">
        <div className="flex items-start gap-3">
          <span className="text-3xl">📖</span>
          <div>
            <p className="text-sm italic leading-relaxed text-foreground">
              &ldquo;The best among you are those who have the best manners and character.&rdquo;
            </p>
            <p className="mt-2 text-xs text-muted-foreground">— Prophet Muhammad ﷺ (Bukhari)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
