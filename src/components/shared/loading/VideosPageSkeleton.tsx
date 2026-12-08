import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { VideoCardSkeleton, ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SkeletonNavbar, SkeletonSidebar } from './SkeletonLayout';

export function VideoHeroSkeleton() {
  return <Skeleton className="aspect-[21/9] max-h-[420px] min-h-[260px] w-full rounded-3xl" />;
}

export function VideoCarouselSkeleton({ heading }: { heading?: string }) {
  return (
    <div className="w-full min-w-0 space-y-4">
      {heading ? <h2 className="text-lg font-semibold">{heading}</h2> : <Skeleton className="h-7 w-44" />}
      <div className="overflow-hidden">
        <div className="-ml-4 flex pb-2">
          {[0, 1, 2].map((index) => (
            <div key={index} className="min-w-0 shrink-0 basis-full pl-4 sm:basis-1/2 lg:basis-1/3">
              <VideoCardSkeleton />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function VideoShortsRowSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-6 w-28" />
      <div className="overflow-hidden">
        <div className="-ml-4 flex">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="min-w-0 shrink-0 basis-1/3 pl-4 sm:basis-1/4 md:basis-1/5 lg:basis-1/6">
              <ShortsCardSkeleton />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function VideosPageSkeleton() {
  return (
    <LoadingSkeleton>
      <div className="flex min-h-screen flex-col">
        <SkeletonNavbar />
        <div className="flex min-w-0 flex-col gap-4 p-6 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="mx-auto flex w-full max-w-[1500px] flex-col gap-10">
              <VideoHeroSkeleton />
              <VideoShortsRowSkeleton />
              <VideoCarouselSkeleton />
              <VideoCarouselSkeleton />
            </div>
          </div>
          <SkeletonSidebar />
        </div>
      </div>
    </LoadingSkeleton>
  );
}
