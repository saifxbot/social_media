import { dehydrate, HydrationBoundary, InfiniteData, QueryClient } from '@tanstack/react-query';
import { POSTS_PER_PAGE } from '@/constants';
import { getFeedPage } from '@/lib/feed/getFeedPage';
import { GetPost, PostIds } from '@/types/definitions';
import { Posts } from './Posts';

/**
 * Renders the home feed with its first page loaded on the server, so posts arrive with the
 * page instead of after the client JavaScript runs. Fills the same cache entries that
 * <Posts>'s `queryFn` fills: the page of post ids and one `['posts', id]` entry per post.
 */
export async function PrefetchedFeedPosts({ userId }: { userId: string }) {
  const qc = new QueryClient();

  try {
    // Round-trip through JSON so the cached posts match what the API returns (e.g. dates as strings).
    const posts: GetPost[] = JSON.parse(JSON.stringify(await getFeedPage(userId, { limit: POSTS_PER_PAGE })));

    posts.forEach((post) => qc.setQueryData(['posts', post.id], post));
    qc.setQueryData<InfiniteData<PostIds, number>>(['users', userId, 'posts', { type: 'feed' }], {
      pages: [posts.map((post) => ({ id: post.id, commentsShown: false }))],
      pageParams: [0],
    });
  } catch (error) {
    // Fall back to loading the first page on the client.
    console.error('[PrefetchedFeedPosts] Failed to prefetch the feed:', error);
  }

  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <Posts type="feed" userId={userId} showEmbeddedShortsRows={false} />
    </HydrationBoundary>
  );
}
