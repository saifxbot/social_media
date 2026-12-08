'use client';

import { MySubscribedChannelsSection } from './MySubscribedChannelsSection';
import { SuggestedChannelsSection } from './SuggestedChannelsSection';
import { TrendingChannelsSection } from './TrendingChannelsSection';

/**
 * Channels landing page. Users who follow channels get their subscriptions first and
 * personalized suggestions; new users start at the suggestions.
 */
export function ChannelsDiscoveryView({ hasSubscriptions }: { hasSubscriptions: boolean }) {
  return (
    <div className="space-y-10 [&>*+*]:border-t [&>*+*]:border-[var(--amanah-border)] [&>*+*]:pt-8">
      <MySubscribedChannelsSection />
      <TrendingChannelsSection />
      <SuggestedChannelsSection personalized={hasSubscriptions} />
    </div>
  );
}
