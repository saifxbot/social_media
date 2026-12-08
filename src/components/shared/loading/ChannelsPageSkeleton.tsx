import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { LoadingSkeleton } from './LoadingSkeleton';
import { SkeletonCategories, SkeletonNavbar } from './SkeletonLayout';

export function ChannelCardSkeleton({ variant = 'browse' }: { variant?: 'browse' | 'suggested' | 'trending' }) {
  if (variant === 'suggested') {
    return (
      <div className="flex h-full flex-col items-center gap-3 rounded-2xl border border-border bg-card p-4">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="w-full space-y-2 py-1">
          <Skeleton className="mx-auto h-5 w-3/4" />
          <Skeleton className="mx-auto h-4 w-5/6" />
        </div>
        <Skeleton className="h-8 w-full" />
        <Skeleton className="mt-auto h-8 w-full rounded-full" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <Skeleton className={variant === 'browse' ? 'h-20 w-full rounded-none' : 'h-[72px] w-full rounded-none'} />
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <Skeleton className="-mt-6 h-12 w-12 rounded-full border-2 border-card" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-5/6" />
        </div>
        {variant === 'trending' && <Skeleton className="h-4 w-1/2" />}
        <div className="mt-auto flex gap-2">
          <Skeleton className="h-8 flex-1 rounded-full" />
          {variant === 'browse' && <Skeleton className="h-8 w-16 rounded-full" />}
        </div>
      </div>
    </div>
  );
}

export function ChannelGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {Array.from({ length: count }, (_, index) => (
        <ChannelCardSkeleton key={index} />
      ))}
    </div>
  );
}

export function ChannelsDiscoverySkeleton() {
  return (
    <div className="space-y-10 [&>*+*]:border-t [&>*+*]:border-border [&>*+*]:pt-8">
      {(['suggested', 'trending'] as const).map((variant) => (
        <div key={variant} className="min-w-0 space-y-4">
          <div className="space-y-2">
            <Skeleton className="h-7 w-56 max-w-full" />
            <Skeleton className="h-5 w-80 max-w-full" />
          </div>
          <div className="overflow-hidden">
            <div className="-ml-4 flex">
              {Array.from({ length: 4 }, (_, index) => (
                <div
                  key={index}
                  className={
                    variant === 'suggested'
                      ? 'shrink-0 basis-[220px] pl-4 sm:basis-1/2 md:basis-1/3 xl:basis-1/4'
                      : 'shrink-0 basis-[240px] pl-4 sm:basis-1/2 md:basis-1/3'
                  }>
                  <ChannelCardSkeleton variant={variant} />
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ChannelsPageSkeleton({ discovery = false }: { discovery?: boolean }) {
  return (
    <LoadingSkeleton>
      <div className="flex flex-col">
        <SkeletonNavbar />
        <div className="flex min-w-0 flex-col gap-4 p-6">
          {discovery ? (
            <ChannelsDiscoverySkeleton />
          ) : (
            <>
              <div className="space-y-3">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-8 w-60 max-w-full" />
                <Skeleton className="h-5 w-96 max-w-full" />
              </div>
              <SkeletonCategories />
              <div className="space-y-4">
                <Skeleton className="h-7 w-48" />
                <ChannelGridSkeleton />
              </div>
            </>
          )}
        </div>
      </div>
    </LoadingSkeleton>
  );
}
