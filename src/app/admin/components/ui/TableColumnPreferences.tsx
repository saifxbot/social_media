import { Columns3, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';

interface TableColumnPreferencesProps {
  label: string;
  columns: ReadonlyArray<{ id: string; label: string }>;
  isColumnVisible: (columnId: string) => boolean;
  onToggleColumn: (columnId: string) => void;
  onReset: () => void;
}

export function TableColumnPreferences({
  label,
  columns,
  isColumnVisible,
  onToggleColumn,
  onReset,
}: TableColumnPreferencesProps) {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = (restoreFocus = false) => {
    setIsOpen(false);
    if (restoreFocus) requestAnimationFrame(() => buttonRef.current?.focus());
  };

  return (
    <div className="relative hidden md:block">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={isOpen}
        aria-controls={`${label}-column-preferences`}
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-11 items-center gap-2 rounded-lg border border-gray-700 bg-[#1a1a1a] px-4 py-2 text-sm text-gray-300 transition-colors hover:border-gray-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400">
        <Columns3 className="h-5 w-5" aria-hidden="true" />
        Columns
      </button>
      {isOpen && (
        <div
          id={`${label}-column-preferences`}
          role="menu"
          aria-label={`${label} table columns`}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closeMenu(true);
            }
          }}
          className="absolute right-0 z-30 mt-2 w-56 rounded-lg border border-gray-700 bg-[#171717] p-2 shadow-xl">
          <p className="px-3 py-2 text-xs font-medium uppercase tracking-wide text-gray-500">Visible columns</p>
          {columns.map((column) => (
            <label
              key={column.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 text-sm text-gray-300 hover:bg-[#252525]">
              <input
                type="checkbox"
                checked={isColumnVisible(column.id)}
                onChange={() => onToggleColumn(column.id)}
                className="h-4 w-4 rounded border-gray-600 bg-[#111111] text-blue-600 focus:ring-blue-400"
              />
              {column.label}
            </label>
          ))}
          <button
            type="button"
            onClick={onReset}
            className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-md border-t border-gray-700 px-3 pt-3 text-sm text-gray-300 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset table layout
          </button>
        </div>
      )}
    </div>
  );
}
