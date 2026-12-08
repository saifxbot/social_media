interface StickySubmitBarProps {
  fileCount: number;
  onCancel: () => void;
  onSubmit: () => void;
}

export function StickySubmitBar({ fileCount, onCancel, onSubmit }: StickySubmitBarProps) {
  const canSubmit = fileCount > 0;

  return (
    <div className="sticky bottom-0 border-t bg-background px-6 py-4">
      <div className="mx-auto flex max-w-4xl items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {fileCount} {fileCount === 1 ? 'video' : 'videos'} selected
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={onCancel}
            className="rounded-lg bg-secondary px-4 py-2 text-secondary-foreground transition-opacity hover:opacity-90">
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={!canSubmit}
            className="rounded-lg bg-primary px-4 py-2 text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
            Start Import
          </button>
        </div>
      </div>
    </div>
  );
}
