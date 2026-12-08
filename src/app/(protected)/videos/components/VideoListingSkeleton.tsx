import { VideoCardSkeleton, ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';
import type { VideoListingType } from '@/lib/client_data_fetching/getVideoListing';

export const VIDEO_LISTING_GRID = 'grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4';
export const SHORTS_LISTING_GRID = 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4';

export function VideoListingSkeleton({ type, count = 6 }: { type: VideoListingType; count?: number }) {
  return (
    <LoadingSkeleton className="w-full">
      <div className={type === 'SHORT' ? SHORTS_LISTING_GRID : VIDEO_LISTING_GRID}>
        {Array.from({ length: count }, (_, index) =>
          type === 'SHORT' ? <ShortsCardSkeleton key={index} /> : <VideoCardSkeleton key={index} showAvatar />,
        )}
      </div>
    </LoadingSkeleton>
  );
}
