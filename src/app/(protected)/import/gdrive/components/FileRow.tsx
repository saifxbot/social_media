import { Video, X } from 'lucide-react';

interface FileRowProps {
  fileName: string;
  fileSize: string;
  fileType: string;
  onRemove: () => void;
}

export function FileRow({ fileName, fileSize, fileType, onRemove }: FileRowProps) {
  return (
    <div className="flex items-center justify-between gap-4 border-b py-3 last:border-b-0">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Video className="h-5 w-5 flex-shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-col">
          <p className="truncate font-semibold">{fileName}</p>
          <p className="text-sm text-muted-foreground">
            {fileSize} • {fileType}
          </p>
        </div>
      </div>
      <button
        onClick={onRemove}
        className="flex-shrink-0 rounded p-1 transition-colors hover:bg-accent"
        aria-label="Remove file">
        <X className="h-5 w-5 text-muted-foreground" />
      </button>
    </div>
  );
}
