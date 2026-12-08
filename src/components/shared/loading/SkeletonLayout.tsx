import { AmanahSkeleton as Skeleton } from '@/components/shared/amanah/AmanahPrimitives';
import { cn } from '@/lib/cn';

export function SkeletonNavbar({ search = true, title = true }: { search?: boolean; title?: boolean }) {
  return (
    <div
      className={cn(
        'flex min-h-16 w-full items-center justify-between gap-4 border-b border-border/40 px-4 py-2.5 sm:px-6 md:-mx-4 md:-mt-4 md:w-[calc(100%+2rem)] lg:px-8',
        search && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(12rem,35rem)_minmax(max-content,1fr)] lg:gap-6',
      )}>
      {title ? (
        <Skeleton className={search ? 'hidden h-7 w-24 max-w-full shrink-0 sm:block lg:w-32' : 'h-7 w-36 max-w-full'} />
      ) : (
        <div className="hidden lg:block" />
      )}
      {search && <Skeleton className="mx-auto h-10 w-full max-w-[35rem] rounded-full" />}
      <div className="hidden shrink-0 gap-2 md:flex md:justify-self-end">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-9 w-9 rounded-full" />
        ))}
      </div>
    </div>
  );
}

export function SkeletonSidebar() {
  return (
    <aside className="order-last w-full min-w-0 shrink-0 space-y-6 lg:w-[280px]">
      <div className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="aspect-video w-full rounded-2xl" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <div className="space-y-5 rounded-2xl border border-border/40 bg-card p-4">
        <Skeleton className="h-5 w-40 max-w-full" />
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

export function SkeletonCategories() {
  return (
    <div className="mb-6 flex gap-3 overflow-hidden px-1 py-2">
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex w-24 shrink-0 flex-col items-center gap-2.5">
          <Skeleton className="h-12 w-12 rounded-full" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}
