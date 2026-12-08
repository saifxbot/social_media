import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';

export function PostSkeleton() {
  return (
    <div className="rounded-2xl border border-border/40 bg-card p-4" aria-hidden="true">
      {/* Header - Avatar + Name */}
      <div className="mb-4 flex items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-full" />
        <div className="min-w-0 flex-1">
          <Skeleton className="mb-2 h-4 w-32 max-w-full" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>

      {/* Content */}
      <div className="mb-4 space-y-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </div>

      {/* Image placeholder */}
      <Skeleton className="mb-4 aspect-video w-full rounded-xl" />

      {/* Actions */}
      <div className="flex justify-between gap-4 border-t border-border/40 pt-3">
        <Skeleton className="h-8 w-16 max-w-full" />
        <Skeleton className="h-8 w-16 max-w-full" />
        <Skeleton className="h-8 w-16 max-w-full" />
      </div>
    </div>
  );
}

export function PostSkeletonList({ count = 3 }: { count?: number }) {
  const skeletons = Array.from({ length: count }, (_, i) => `post-skeleton-${i}`);
  return (
    <LoadingSkeleton className="space-y-4 [&>div]:space-y-4">
      {skeletons.map((id) => (
        <PostSkeleton key={id} />
      ))}
    </LoadingSkeleton>
  );
}
