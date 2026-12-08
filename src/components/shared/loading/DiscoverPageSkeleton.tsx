import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { DiscoverCardSkeleton } from '@/components/discovery/DiscoverCardSkeleton';
import { ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SkeletonCategories, SkeletonNavbar, SkeletonSidebar } from './SkeletonLayout';

export function DiscoverShortsSkeleton() {
  return (
    <div className="overflow-hidden">
      <div className="-ml-4 flex pb-2">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="min-w-0 shrink-0 basis-1/2 pl-4 sm:basis-1/3 md:basis-1/4 lg:basis-1/5">
            <ShortsCardSkeleton />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DiscoverContentSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-5 w-28" />
        <DiscoverShortsSkeleton />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <div className="grid w-full grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <DiscoverCardSkeleton key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function DiscoverPageSkeleton() {
  return (
    <LoadingSkeleton>
      <div className="flex min-h-screen flex-col">
        <SkeletonNavbar />
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-6 p-6 md:p-8 lg:flex-row lg:items-start lg:gap-8">
          <div className="min-w-0 flex-1">
            <Skeleton className="mb-4 h-6 w-44" />
            <SkeletonCategories />
            <DiscoverContentSkeleton />
          </div>
          <SkeletonSidebar />
        </div>
      </div>
    </LoadingSkeleton>
  );
}
