import { /* CreatePostModalLauncher, */ PostSkeletonList } from '@/components/posts';
import { PrefetchedFeedPosts } from '@/components/posts/PrefetchedFeedPosts';
import { Suspense } from 'react';
import { ThemeSwitch } from '@/components/shared/misc';
import { getServerUser } from '@/lib/getServerUser';
// import { AIPostSuggestions } from '@/components/ai';
import { ProfileCompletionBanner } from '@/components/profile';
import { FeedSidebar } from '@/components/shared/ui/FeedSidebar';
import { FeedShortsRow } from '@/components/posts/FeedShortsRow';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { DashboardNavbar, DashboardSearchInput } from '@/components/shared/dashboard';
import { DashboardSearchFeed } from '@/components/feed';
import { FeedPostModal } from '@/components/feed/FeedPostModal';
import { getTranslations } from 'next-intl/server';

export async function generateMetadata() {
  const t = await getTranslations('feed');
  return {
    title: `Amanah | ${t('pageTitle')}`,
  };
}

interface PageProps {
  searchParams: Promise<{
    search?: string;
    tab?: string;
    enable_media_upload?: string;
  }>;
}

export default async function Page({ searchParams }: PageProps) {
  const [user] = await getServerUser();
  const resolvedSearchParams = await searchParams;
  const search = resolvedSearchParams?.search || '';
  const tab = resolvedSearchParams?.tab || 'videos';
  // Media attachments are part of the standard create-post experience. Keep the
  // query parameter only as an explicit opt-out for constrained environments.
  // const hideMediaUpload = resolvedSearchParams?.enable_media_upload === 'false';

  return (
    <div className="flex w-full flex-col px-3 md:px-0 lg:grid lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-x-6">
      {/* No page title: the feed is the home surface (reached via the logo), like other social apps. */}
      <DashboardNavbar
        layout="feed"
        actions={<DashboardSearchInput />}
        trailing={
          <>
            <SettingsButton />
            <SupportButton />
            <NotificationBellButton />
            <MessageButton />
            <ThemeSwitch />
            <ProfileIconDropdown />
          </>
        }
      />

      {/* Content row — capped at a sane total width and centered, rather than centering
          an unconstrained flex row (which left huge empty margins on wide screens). */}
      <div className="contents">
        {/* Main feed column — capped width so the feed has breathing room next to both sidebars */}
        <div className="mx-auto mt-4 w-full min-w-0 max-w-[750px] overflow-x-clip">
          {search ? (
            <DashboardSearchFeed query={search} activeTab={tab} />
          ) : (
            <>
              <ProfileCompletionBanner />
              {/* <CreatePostModalLauncher hideMediaUpload={hideMediaUpload} /> */}
              <FeedShortsRow />
              {/* <AIPostSuggestions /> */}
              {/* The first page is loaded on the server; the rest of the page streams without waiting for it. */}
              {user && (
                <Suspense fallback={<PostSkeletonList />}>
                  <PrefetchedFeedPosts userId={user.id} />
                </Suspense>
              )}
            </>
          )}
        </div>

        {/* Right sidebar */}
        <div className="order-last mt-4 min-w-0">
          <FeedSidebar />
        </div>
      </div>

      {/* Modal for viewing post/video details */}
      <FeedPostModal />
    </div>
  );
}
