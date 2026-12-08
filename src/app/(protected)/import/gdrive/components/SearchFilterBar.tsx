import { Search } from 'lucide-react';
interface SearchFilterBarProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  totalFiles: number;
  filteredFiles: number;
  onBulkSanitize: () => void;
}

export default function SearchFilterBar({
  searchTerm,
  onSearchChange,
  totalFiles,
  filteredFiles,
  onBulkSanitize,
}: SearchFilterBarProps) {
  if (totalFiles === 0) return null;

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search files by name, folder, or playlist..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-md border border-border bg-background py-2 pl-10 pr-4 text-foreground placeholder:text-muted-foreground focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          onClick={onBulkSanitize}
          className="whitespace-nowrap rounded-md bg-muted px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          title="Auto-fix all invalid filenames">
          Sanitize All Names
        </button>
        <div className="whitespace-nowrap text-sm text-muted-foreground">
          {filteredFiles !== totalFiles ? (
            <>
              Showing {filteredFiles} of {totalFiles} files
            </>
          ) : (
            <>
              {totalFiles} file{totalFiles !== 1 ? 's' : ''} selected
            </>
          )}
        </div>
      </div>
    </div>
  );
}
