import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { cn } from '@/lib/cn';

export function VideoCardSkeleton({ showAvatar = false }: { showAvatar?: boolean }) {
  return (
    <div className="min-w-0" aria-hidden="true">
      {/* Thumbnail */}
      <Skeleton className="aspect-video w-full rounded-2xl" />

      {/* Info */}
      <div className="flex gap-3 pt-3">
        {showAvatar && <Skeleton className="h-9 w-9 shrink-0 rounded-full" />}
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
    </div>
  );
}

export function VideoGridSkeleton({
  count = 8,
  className,
  showAvatar = false,
}: {
  count?: number;
  className?: string;
  showAvatar?: boolean;
}) {
  const skeletons = Array.from({ length: count }, (_, i) => `video-skeleton-${i}`);
  return (
    <div className={cn('grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', className)}>
      {skeletons.map((id) => (
        <VideoCardSkeleton key={id} showAvatar={showAvatar} />
      ))}
    </div>
  );
}

export function ShortsCardSkeleton() {
  return <Skeleton className="aspect-[9/16] w-full rounded-2xl" />;
}
