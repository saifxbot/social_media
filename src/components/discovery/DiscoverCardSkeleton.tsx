import { cn } from '@/lib/cn';
import { AmanahSkeleton } from '@/components/shared/amanah/AmanahPrimitives';

export function DiscoverCardSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <AmanahSkeleton className="w-full rounded-2xl" style={{ aspectRatio: '16/9' }} />
      <div className="flex gap-3 px-1">
        <AmanahSkeleton className="mt-0.5 h-9 w-9 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2 pt-0.5">
          <AmanahSkeleton className="h-3.5 w-full rounded" />
          <AmanahSkeleton className={cn('rounded', compact ? 'h-3 w-2/3' : 'h-3.5 w-4/5')} />
          {!compact && <AmanahSkeleton className="h-3 w-2/3 rounded" />}
        </div>
      </div>
    </div>
  );
}
