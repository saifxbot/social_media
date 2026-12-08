'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import useOnScreen from '@/hooks/useOnScreen';
import { useVideosFeed } from '@/features/posts/hooks/useVideosFeed';
import { AllCaughtUp } from '@/components/shared/ui/feedback';
import { SomethingWentWrong } from '@/components/shared/ui/feedback';
import { VideoCard } from './VideoCard';

const SKELETON_COUNT = 12;

export const VideosFeed = ({ search }: { search?: string } = {}) => {
  const t = useTranslations('videos');
  const bottomRef = useRef<HTMLDivElement>(null);
  const isBottomOnScreen = useOnScreen(bottomRef);

  const { data, isPending, isError, fetchNextPage, hasNextPage, isFetchingNextPage } = useVideosFeed({ search });

  useEffect(() => {
    if (isBottomOnScreen && hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [isBottomOnScreen, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isPending) {
    return (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: SKELETON_COUNT }).map((_, i) => (
          <div key={i} className="aspect-square animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  }

  if (isError) return <SomethingWentWrong />;

  const posts = data.pages.flat();

  if (!posts.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {search ? t('noVideosMatch', { query: search }) : t('noVideosYet')}
      </p>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {posts.map((post) => (
          <VideoCard key={post.id} post={post} routePath="/videos" />
        ))}
      </div>

      <div ref={bottomRef} className="min-h-[16px]">
        {isFetchingNextPage && (
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="aspect-square animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        )}
      </div>

      {!isFetchingNextPage && !hasNextPage && <AllCaughtUp />}
    </>
  );
};
