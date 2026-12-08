import { Skeleton } from './Skeleton';

interface DataTableSkeletonProps {
  columns: number;
  rows?: number;
}

export function DataTableSkeleton({ columns, rows = 5 }: DataTableSkeletonProps) {
  return (
    <div className="overflow-hidden" aria-busy="true" aria-label="Loading data">
      <div className="space-y-px bg-gray-800">
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div
            key={rowIndex}
            className="grid min-h-20 gap-4 bg-[#111111] px-6 py-4"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
            {Array.from({ length: columns }, (_, columnIndex) => (
              <Skeleton key={columnIndex} className={`h-5 ${columnIndex === 0 ? 'w-4/5' : 'w-3/5'}`} />
            ))}
          </div>
        ))}
      </div>
      <span className="sr-only">Loading data</span>
    </div>
  );
}
