'use client';

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import useOnScreen from '@/hooks/useOnScreen';
import { useDiscoverMixedFeed } from '@/features/posts/hooks/useDiscoverFeed';
import { SomethingWentWrong, AllCaughtUp } from '@/components/shared/ui/feedback';
import { Post, PostSkeletonList } from '@/components/posts';
import { FeedShortsRow } from '@/components/posts/FeedShortsRow';
import { DiscoverEmptyState } from './DiscoverEmptyState';

/** After this many posts, another shorts row is slotted in (only when the feed is long enough). */
const SHORTS_ROW_EVERY = 4;

export function DiscoverCards({ category, search }: { category: string; search: string }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const [shownComments, setShownComments] = useState<Set<number>>(() => new Set());
  const isBottomOnScreen = useOnScreen(bottomRef, '0px 0px 1500px 0px');
  const toggleComments = useCallback(async (postId: number) => {
    setShownComments((prev) => {
      const next = new Set(prev);
      if (!next.delete(postId)) next.add(postId);
      return next;
    });
  }, []);

  const { data, isPending, isError, fetchNextPage, hasNextPage, isFetchingNextPage } = useDiscoverMixedFeed({
    category,
    search,
  });

  useEffect(() => {
    if (isBottomOnScreen && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [isBottomOnScreen, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isPending) {
    return (
      <div>
        <PostSkeletonList count={3} />
        <div ref={bottomRef} className="min-h-[16px]" />
      </div>
    );
  }

  if (isError) return <SomethingWentWrong />;

  const posts = data?.pages.flat() ?? [];

  if (!posts.length) {
    return <DiscoverEmptyState search={search} />;
  }

  return (
    <div>
      <FeedShortsRow />

      {posts.map((post, index) => (
        <Fragment key={post.id}>
          {index > 0 && index % SHORTS_ROW_EVERY === 0 && <FeedShortsRow />}
          <Post id={post.id} commentsShown={shownComments.has(post.id)} toggleComments={toggleComments} index={index} />
        </Fragment>
      ))}

      <div ref={bottomRef} className="min-h-[16px]">
        {isFetchingNextPage && <PostSkeletonList count={2} />}
      </div>
      {!hasNextPage && posts.length > 0 && <AllCaughtUp />}
    </div>
  );
}
