import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { VideoGridSkeleton, ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SkeletonNavbar } from './SkeletonLayout';

export function ChannelFeaturedSkeleton() {
  return (
    <div className="flex flex-col gap-6 rounded-2xl bg-muted/20 p-4 md:flex-row">
      <Skeleton className="aspect-video w-full shrink-0 rounded-xl md:w-[320px]" />
      <div className="min-w-0 flex-1 space-y-3 py-1">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-full" />
      </div>
    </div>
  );
}

export function ChannelDetailsSkeleton() {
  return (
    <LoadingSkeleton>
      <div className="flex flex-col">
        <div className="px-3 pt-4">
          <Skeleton className="h-[180px] w-full rounded-2xl" />
          <div className="mt-5 flex items-start gap-5">
            <Skeleton className="h-20 w-20 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-7 w-64 max-w-full" />
              <Skeleton className="mt-2 h-4 w-72 max-w-full" />
              <Skeleton className="mt-3 h-4 w-96 max-w-full" />
              <Skeleton className="mt-4 h-10 w-28 rounded-full" />
            </div>
          </div>
        </div>
        <div className="mt-4 px-6">
          <div className="flex gap-6 overflow-hidden border-b border-border py-3">
            {Array.from({ length: 7 }, (_, index) => (
              <Skeleton key={index} className="h-5 w-16 shrink-0" />
            ))}
          </div>
          <div className="mt-8 space-y-10 rounded-2xl bg-card p-5">
            <ChannelFeaturedSkeleton />
            <div className="space-y-4">
              <Skeleton className="h-6 w-24" />
              <VideoGridSkeleton count={4} />
            </div>
            <div className="space-y-4 border-t border-border/40 pt-8">
              <Skeleton className="h-6 w-24" />
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {Array.from({ length: 6 }, (_, index) => (
                  <ShortsCardSkeleton key={index} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </LoadingSkeleton>
  );
}

export function ChannelPageSkeleton() {
  return (
    <div className="flex flex-col">
      <div aria-hidden="true">
        <SkeletonNavbar search={false} />
      </div>
      <ChannelDetailsSkeleton />
    </div>
  );
}
