import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { PostSkeletonList } from '@/components/posts/PostSkeleton';
import { ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SkeletonNavbar, SkeletonSidebar } from './SkeletonLayout';

export function FeedShortsSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="w-[112px] shrink-0 grow-0 sm:w-[120px]">
          <ShortsCardSkeleton />
        </div>
      ))}
    </div>
  );
}

export function FeedPageSkeleton() {
  return (
    <LoadingSkeleton>
      <div className="flex flex-col">
        <SkeletonNavbar title={false} />
        <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-3 pt-4 md:px-0 lg:flex-row lg:items-start lg:gap-8 xl:gap-12">
          <div className="mx-auto w-full min-w-0 max-w-[720px] flex-1 lg:mx-0">
            <div className="mb-4">
              <div className="mb-3 flex h-5 items-center justify-between">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-12" />
              </div>
              <FeedShortsSkeleton />
            </div>
            <PostSkeletonList count={3} />
          </div>
          <SkeletonSidebar />
        </div>
      </div>
    </LoadingSkeleton>
  );
}
