import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

type SortDirection = 'asc' | 'desc';

interface SortableHeaderProps {
  label: string;
  column: string;
  activeColumn: string;
  direction: SortDirection;
  onSort: (column: string) => void;
  align?: 'left' | 'right';
}

export function SortableHeader({
  label,
  column,
  activeColumn,
  direction,
  onSort,
  align = 'left',
}: SortableHeaderProps) {
  const isActive = activeColumn === column;
  const Icon = isActive ? (direction === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;

  return (
    <th
      aria-sort={isActive ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-6 py-3 text-xs uppercase tracking-wider ${align === 'right' ? 'text-right' : 'text-left'}`}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex min-h-11 items-center gap-1.5 py-1 transition-colors hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400 ${
          isActive ? 'text-white' : 'text-gray-500'
        }`}>
        {label}
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}
