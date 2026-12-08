'use client';

import { InfiniteData, QueryKey, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { GetPost, PostIds } from '@/types/definitions';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useOnScreen from '@/hooks/useOnScreen';
import { AnimatePresence, motion } from 'framer-motion';
import { NO_PREV_DATA_LOADED, POSTS_PER_PAGE } from '@/constants';
import { chunk } from 'lodash';
import { useShouldAnimate } from '@/hooks/useShouldAnimate';
import { deductLowerMultiple } from '@/lib/deductLowerMultiple';
import SvgForwardArrow from '@/svg_components/ForwardArrow';
import { postFramerVariants } from '@/lib/framerVariants';
import { SomethingWentWrong, AllCaughtUp } from '@/components/shared/ui/feedback';
import { ButtonNaked } from '@/components/shared/ui/button';
import { Post } from './Post';
import { PostSkeletonList } from './PostSkeleton';
import { FeedShortsRow } from './FeedShortsRow';
import { SponsoredAdCard } from '@/components/ads/SponsoredAdCard';
import { pickFeedAd, useFeedAds } from '@/features/ads/hooks/useFeedAds';
import { CONTENT_SOURCE } from '@/lib/analytics-events';

// Cached feed data younger than this is not refetched on mount.
const FRESH_FEED_MS = 60_000;

// If the `type` is 'profile' or 'feed', the `userId` property is required
// If the `type` is 'hashtag', the `hashtag` property is required
type PostsProps = (
  | {
      type: 'hashtag';
      userId?: undefined;
      hashtag: string;
      showEmbeddedShortsRows?: boolean;
    }
  | {
      type: 'profile' | 'feed';
      userId: string;
      hashtag?: undefined;
      showEmbeddedShortsRows?: boolean;
    }
) & {
  onContentStateChange?: (hasContent: boolean, isLoading: boolean) => void;
};

export function Posts({ type, hashtag, userId, showEmbeddedShortsRows = true, onContentStateChange }: PostsProps) {
  const qc = useQueryClient();
  // Need to memoize `queryKey`, so when used in a dependency array, it won't trigger the `useEffect`/`useCallback`
  const queryKey = useMemo(
    () => (type === 'hashtag' ? ['posts', { hashtag }] : ['users', userId, 'posts', { type }]),
    [type, userId, hashtag],
  );
  const topElRef = useRef<HTMLDivElement>(null);
  const isTopOnScreen = useOnScreen(topElRef);
  const bottomElRef = useRef<HTMLDivElement>(null);
  // Start loading the next feed page before the user reaches the last post.
  const prefetchDistancePx = type === 'feed' ? 1500 : 0;
  const isBottomOnScreen = useOnScreen(bottomElRef, `0px 0px ${prefetchDistancePx}px 0px`);
  // `shouldAnimate` is `false` when the browser's back button is pressed
  // `true` when the page is pushed
  const { shouldAnimate } = useShouldAnimate();
  const [isDocumentVisible, setIsDocumentVisible] = useState(true);
  // This keeps track of the number of pages loaded by the `fetchPreviousPage()`
  const [numberOfNewPostsLoaded, setNumberOfNewPostsLoaded] = useState(0);

  const { data: feedAds } = useFeedAds(type === 'feed');
  const [hiddenAdIds, setHiddenAdIds] = useState<Set<string>>(() => new Set());
  const handleAdHidden = useCallback((adId: string) => {
    setHiddenAdIds((prev) => {
      if (prev.has(adId)) return prev;
      const next = new Set(prev);
      next.add(adId);
      return next;
    });
  }, []);
  const handleAdUnhidden = useCallback((adId: string) => {
    setHiddenAdIds((prev) => {
      if (!prev.has(adId)) return prev;
      const next = new Set(prev);
      next.delete(adId);
      return next;
    });
  }, []);

  const {
    data,
    error,
    isPending,
    isError,
    isFetching,
    fetchNextPage, // Fetches (older) posts in 'descending' order, starting from the last page's last item (bottom of page)
    hasNextPage,
    fetchPreviousPage, // Fetches (newer) posts in 'ascending' order, starting from the latest page's latest item (top of page)
    isFetchingNextPage,
  } = useInfiniteQuery<PostIds, Error, InfiniteData<PostIds>, QueryKey, number>({
    queryKey,
    initialPageParam: 0,
    queryFn: async ({ pageParam: cursor, direction }): Promise<PostIds> => {
      const isForwards = direction === 'forward';
      const isBackwards = !isForwards;
      const params = new URLSearchParams('');

      // If the direction is 'backwards', load all new posts by setting a high `limit`
      params.set('limit', isForwards ? POSTS_PER_PAGE.toString() : '100');
      params.set('cursor', cursor.toString());
      params.set('sort-direction', isForwards ? 'desc' : 'asc');

      const fetchUrl =
        type === 'hashtag'
          ? `/api/posts/hashtag/${hashtag}`
          : `/api/users/${userId}/${type === 'profile' ? 'posts' : 'feed'}`;
      const res = await fetch(`${fetchUrl}?${params.toString()}`);

      if (!res.ok) throw Error('Failed to load posts.');
      const posts = (await res.json()) as GetPost[];

      if (!posts.length && isBackwards) {
        // Prevent React Query from 'prepending' the data with an empty array
        throw new Error(NO_PREV_DATA_LOADED);
      }

      if (isBackwards) {
        setNumberOfNewPostsLoaded((prev) => prev + posts.length);
      }

      const postIds = posts.map((post) => {
        // Set query data for each `post`, these queries will be used by the <Post> component
        qc.setQueryData(['posts', post.id], post);

        // If the `post` already exists in `data`, make sure to use its current `commentsShown`
        // value to prevent the post's comment section from closing if it is already shown
        const currentPostId = data?.pages.flat().find(({ id }) => id === post.id);
        return {
          id: post.id,
          commentsShown: currentPostId?.commentsShown || false,
        };
      });

      // When the direction is 'backwards', the `postIds` are in ascending order
      // Reverse it so that the latest post comes first in the array
      return isForwards ? postIds : postIds.reverse();
    },
    getNextPageParam: (lastPage, pages) => {
      // If the `pages` `length` is 0, that means there is not a single post to load
      if (pages.length === 0) return undefined;

      // If the last page doesn't have posts, that means the end is reached
      if (lastPage.length === 0) return undefined;

      // Return the id of the last post, this will serve as the cursor
      // that will be passed to `queryFn` as `pageParam` property
      return lastPage.slice(-1)[0].id;
    },
    getPreviousPageParam: (firstPage) => {
      if (firstPage.length > 0) return firstPage[0].id;
      return 0;
    },
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    retry: false,
  });

  // The 30-second "new posts" check calls fetchPreviousPage(), whose queryFn throws
  // NO_PREV_DATA_LOADED when nothing is new (so React Query doesn't prepend an empty page).
  // That leaves the query in an error state, but it is not a real failure: it must not stop
  // infinite scroll or hide the end-of-feed message.
  const hasLoadError = isError && error?.message !== NO_PREV_DATA_LOADED;

  const hasContent = (data?.pages.flat().length ?? 0) > 0;

  useEffect(() => {
    onContentStateChange?.(hasContent, isPending);
  }, [hasContent, isPending, onContentStateChange]);

  useEffect(() => {
    // Refresh on navigation to pick up follow changes, keeping cached posts
    // visible while the updated feed is loading. Skip it when the data is under a minute
    // old (e.g. the first page was just rendered on the server) to avoid a duplicate request.
    const dataUpdatedAt = qc.getQueryState(queryKey)?.dataUpdatedAt ?? 0;
    if (shouldAnimate && Date.now() - dataUpdatedAt > FRESH_FEED_MS) {
      // Explicitly invalidate because staleTime is Infinity.
      void qc.invalidateQueries({ queryKey, exact: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const updateDocumentVisibility = () => setIsDocumentVisible(document.visibilityState === 'visible');
    updateDocumentVisibility();
    document.addEventListener('visibilitychange', updateDocumentVisibility);
    return () => document.removeEventListener('visibilitychange', updateDocumentVisibility);
  }, []);

  useEffect(() => {
    // Poll only while the feed is visible at the top. This preserves the new-post indicator
    // without sending background requests while the user is elsewhere in the app or browser.
    if (!isDocumentVisible || !isTopOnScreen) return undefined;

    const checkForNewPosts = () => {
      if (!isFetching) void fetchPreviousPage();
    };

    const interval = window.setInterval(checkForNewPosts, 30_000);
    return () => clearInterval(interval);
  }, [fetchPreviousPage, isDocumentVisible, isFetching, isTopOnScreen]);

  useEffect(() => {
    if (!isDocumentVisible || !hasNextPage || isFetching || hasLoadError) return;
    // IntersectionObserver only reports changes. After a fast scroll it can miss the moment the
    // loader came back into range, leaving the user at the bottom with nothing loading. So when a
    // fetch finishes, also measure the loader directly instead of relying only on the last report.
    const loader = bottomElRef.current;
    const isLoaderInRange =
      isBottomOnScreen ||
      (loader != null && loader.getBoundingClientRect().top < window.innerHeight + prefetchDistancePx);
    if (isLoaderInRange) void fetchNextPage();
  }, [isDocumentVisible, isBottomOnScreen, hasNextPage, fetchNextPage, isFetching, hasLoadError, prefetchDistancePx]);

  useEffect(() => {
    // If top of <Posts> is on screen and the `numberOfNewPostsLoaded` is more than 0,
    // reset the `numberOfNewPostsLoaded`
    if (isTopOnScreen && numberOfNewPostsLoaded) {
      setTimeout(() => setNumberOfNewPostsLoaded(0), 1000);
    }
  }, [isTopOnScreen, numberOfNewPostsLoaded]);

  const viewNewlyLoadedPosts = useCallback(() => {
    topElRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const toggleComments = useCallback(
    async (postId: number) => {
      qc.setQueryData<InfiniteData<{ id: number; commentsShown: boolean }[]>>(queryKey, (oldData) => {
        if (!oldData) return oldData;

        // Flatten the old pages
        const newPosts = oldData?.pages.flat();

        // Find the index of the post
        const index = newPosts.findIndex((post) => post.id === postId);

        // Get the value of the old post
        const oldPost = newPosts[index];

        // Toggle the `commentsShown` boolean property of the target post
        newPosts[index] = {
          ...oldPost,
          commentsShown: !oldPost.commentsShown,
        };

        return {
          pages: chunk(newPosts, POSTS_PER_PAGE),
          pageParams: oldData.pageParams,
        };
      });
    },
    [qc, queryKey],
  );

  const newPostsLoadedButtonVariants = useMemo(
    () => ({
      hidden: { height: 0 },
      visible: { height: 'auto' },
    }),
    [],
  );
  const postTransition = useCallback(
    (i: number) => ({
      delay: deductLowerMultiple(i, POSTS_PER_PAGE) * 0.115,
    }),
    [],
  );
  // `overflowAnchor: 'none'` keeps the browser from choosing the loader (or its skeletons) as the
  // scroll anchor. Otherwise, after a fast scroll lands on the skeletons, every new page inserted
  // above them shifts the scroll down to keep the skeletons in view, so the sentinel never leaves
  // the viewport and the feed fetches page after page without the user scrolling.
  const bottomLoaderStyle = useMemo(
    () => ({ display: data ? 'block' : 'none', overflowAnchor: 'none' as const }),
    [data],
  );

  return (
    <>
      <div ref={topElRef} />
      <div className="flex flex-col">
        <AnimatePresence>
          {numberOfNewPostsLoaded !== 0 && (
            <motion.div
              // eslint-disable-next-line @typescript-eslint/no-use-before-define
              variants={newPostsLoadedButtonVariants}
              initial="hidden"
              animate="visible"
              exit="hidden"
              className="sticky top-5 z-10 mx-auto overflow-hidden">
              <ButtonNaked
                onPress={viewNewlyLoadedPosts}
                className="mt-4 inline-flex cursor-pointer select-none items-center gap-3 rounded-full bg-primary px-4 py-2 hover:bg-primary-accent">
                <div className="-rotate-90 rounded-full border-2 border-border bg-muted/70 p-[6px]">
                  <SvgForwardArrow className="h-5 w-5" />
                </div>
                <p className="text-primary-foreground">
                  <b>{numberOfNewPostsLoaded}</b> new {numberOfNewPostsLoaded > 1 ? 'posts' : 'post'} loaded
                </p>
              </ButtonNaked>
            </motion.div>
          )}
        </AnimatePresence>
        {isPending ? (
          <PostSkeletonList count={3} />
        ) : (
          <AnimatePresence>
            {data?.pages.map((page, pageIndex) => {
              return page.map((post, i) => {
                const globalIndex = pageIndex * POSTS_PER_PAGE + i;
                // The feed page can keep a single, dedicated Shorts module above the post list.
                // Other callers retain the existing optional in-feed placement.
                const showShorts =
                  showEmbeddedShortsRows && globalIndex > 0 && globalIndex % 5 === 0 && globalIndex >= 10;
                const sponsoredAd = type === 'feed' ? pickFeedAd(feedAds, globalIndex) : null;
                return (
                  <Fragment key={post.id}>
                    {showShorts && <FeedShortsRow key={`shorts-${globalIndex}`} />}
                    {sponsoredAd && userId && (
                      <SponsoredAdCard
                        key={`ad-${sponsoredAd.adId}-${globalIndex}`}
                        ad={sponsoredAd}
                        userId={userId}
                        isHiddenElsewhere={hiddenAdIds.has(sponsoredAd.adId)}
                        onHidden={handleAdHidden}
                        onUnhidden={handleAdUnhidden}
                      />
                    )}
                    <motion.div
                      variants={postFramerVariants}
                      initial={shouldAnimate ? 'start' : false}
                      animate="animate"
                      exit="exit"
                      transition={postTransition(i)}
                      key={post.id}>
                      <Post
                        id={post.id}
                        contentSource={
                          type === 'feed'
                            ? CONTENT_SOURCE.HOMEPAGE_FEED
                            : type === 'profile'
                            ? CONTENT_SOURCE.PROFILE_PAGE
                            : CONTENT_SOURCE.DISCOVER_PAGE
                        }
                        commentsShown={post.commentsShown}
                        toggleComments={toggleComments}
                        index={globalIndex}
                      />
                    </motion.div>
                  </Fragment>
                );
              });
            })}
          </AnimatePresence>
        )}
      </div>

      <div
        className="min-h-[16px]"
        ref={bottomElRef}
        /**
         * The first page will be initially loaded by React Query
         * so the bottom loader has to be hidden first
         */
        style={bottomLoaderStyle}>
        {isFetchingNextPage && <PostSkeletonList count={2} />}
      </div>
      {hasLoadError && <SomethingWentWrong />}
      {!hasLoadError && !isPending && !isFetchingNextPage && !hasNextPage && <AllCaughtUp />}
    </>
  );
}
