import { X, ChevronDown } from 'lucide-react';

export interface SelectedFile {
  id: string;
  name: string;
  parentName?: string | null;
  size?: string;
  contentType: 'video' | 'short';
  playlistName?: string | null;
  inferred?: {
    contentType?: boolean;
    playlistName?: boolean;
  };
}

interface Props {
  files: SelectedFile[];
  onRemoveFile: (id: string) => void;
  onUpdateFile: (id: string, patch: Partial<SelectedFile>) => void;
}

export function SelectedFilesCard({ files, onRemoveFile, onUpdateFile }: Props) {
  if (!files.length) return null;

  return (
    <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
      <div className="border-b px-4 py-3">
        <h3 className="text-sm font-semibold">Selected files</h3>
        <p className="text-xs text-muted-foreground">Review and adjust how these videos will be imported</p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">Name</th>
              <th className="px-3 py-2 text-left">Folder</th>
              <th className="px-3 py-2 text-left">Type</th>
              <th className="px-3 py-2 text-left">Playlist</th>
              <th className="px-3 py-2 text-right">Size</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>

          <tbody>
            {files.map((file) => (
              <tr key={file.id} className="border-t hover:bg-muted/40">
                <td className="max-w-[240px] truncate px-3 py-2 font-medium">
                  {/* {file.name} */}

                  <input
                    type="text"
                    value={file.name ?? ''}
                    placeholder="—"
                    onChange={(e) => onUpdateFile(file.id, { name: e.target.value })}
                    className="w-full rounded-md border bg-background px-2 py-1 text-xs"
                  />
                </td>

                <td className="max-w-[160px] truncate px-3 py-2 text-muted-foreground">
                  {file.parentName ?? 'My Drive'}
                </td>

                <td className="px-3 py-2">
                  <select
                    value={file.contentType ?? (file.parentName?.toLowerCase().includes('-short-') ? 'short' : 'video')}
                    onChange={(e) =>
                      onUpdateFile(file.id, {
                        contentType: e.target.value as 'video' | 'short',
                      })
                    }
                    className="rounded-md border bg-background px-2 py-1 text-xs">
                    <option value="video">Video</option>
                    <option value="short">Short</option>
                  </select>

                  {file.inferred?.contentType && <span className="ml-1 text-[10px] text-muted-foreground">auto</span>}
                </td>

                <td className="px-3 py-2">
                  <input
                    type="text"
                    value={file.playlistName ?? ''}
                    placeholder="—"
                    onChange={(e) => onUpdateFile(file.id, { playlistName: e.target.value })}
                    className="w-full rounded-md border bg-background px-2 py-1 text-xs"
                  />
                  {file.inferred?.playlistName && <span className="ml-1 text-[10px] text-muted-foreground">auto</span>}
                </td>

                <td className="px-3 py-2 text-right text-muted-foreground">{file.size ?? '—'}</td>

                <td className="px-2 py-2 text-right">
                  <button
                    onClick={() => onRemoveFile(file.id)}
                    className="text-muted-foreground hover:text-destructive">
                    <X size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
