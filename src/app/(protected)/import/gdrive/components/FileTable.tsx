import { SelectedFile } from '../types';
import { FileVideo } from 'lucide-react';
import FileTableRow from './FileTableRow';

interface FileTableProps {
  files: SelectedFile[];
  onRemoveFile: (id: string) => void;
  onUpdateFile: (id: string, patch: Partial<SelectedFile>) => void;
}

export default function FileTable({ files, onRemoveFile, onUpdateFile }: FileTableProps) {
  if (files.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-12 text-center">
        <FileVideo className="mx-auto mb-3 h-12 w-12 text-muted-foreground" />
        <p className="text-foreground">No files selected</p>
        <p className="mt-1 text-sm text-muted-foreground">Click "Select from Google Drive" to choose video files</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="border-b border-border bg-muted/50">
            <tr>
              <th className="w-10 px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                #
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                File Name
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Folder
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Type
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Size
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Modified
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Playlist
              </th>
              <th className="w-10 px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {files.map((file, index) => (
              <FileTableRow key={file.id} file={file} index={index} onRemove={onRemoveFile} onUpdate={onUpdateFile} />
            ))}
          </tbody>
        </table>
      </div>

      {files.length > 50 && (
        <div className="border-t border-border bg-muted/50 px-4 py-2 text-center text-xs text-muted-foreground">
          Showing all {files.length} files. Scroll to view more.
        </div>
      )}
    </div>
  );
}
