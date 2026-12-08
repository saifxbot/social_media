import { useState } from 'react';
import { SelectedFile } from '../types';
import { validateFilename, sanitizeFilename } from '../utils';
import { FileVideo, HardDrive, Calendar, Folder, X } from 'lucide-react';
interface FileTableRowProps {
  file: SelectedFile;
  index: number;
  onRemove: (id: string) => void;
  onUpdate: (id: string, patch: Partial<SelectedFile>) => void;
}

export default function FileTableRow({ file, index, onRemove, onUpdate }: FileTableRowProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(file.name);
  const [nameError, setNameError] = useState<string | null>(null);

  const formatDate = (dateString?: string) => {
    if (!dateString) return '—';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return '—';
    }
  };

  const handleNameChange = (value: string) => {
    setTempName(value);
    const validation = validateFilename(value);
    setNameError(validation.isValid ? null : validation.error || null);
  };

  const handleNameBlur = () => {
    const validation = validateFilename(tempName);

    if (validation.isValid && tempName !== file.name) {
      onUpdate(file.id, { name: tempName });
      setIsEditingName(false);
      setNameError(null);
    } else if (!validation.isValid) {
      // Show error but don't exit edit mode
      setNameError(validation.error || 'Invalid filename');
    } else {
      // No change, just exit
      setIsEditingName(false);
      setNameError(null);
    }
  };

  const handleNameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      setTempName(file.name);
      setNameError(null);
      setIsEditingName(false);
    }
  };

  const handleAutoFix = () => {
    const sanitized = sanitizeFilename(tempName);
    setTempName(sanitized);
    const validation = validateFilename(sanitized);
    setNameError(validation.isValid ? null : validation.error || null);
  };

  return (
    <tr className="transition-colors hover:bg-muted/50">
      <td className="px-4 py-3 text-sm text-muted-foreground">{index + 1}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-2">
          {file.thumbnailUrl ? (
            <img src={file.thumbnailUrl} alt="" className="h-10 w-10 flex-shrink-0 rounded object-cover" />
          ) : (
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded bg-muted">
              <FileVideo className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            {isEditingName ? (
              <div className="space-y-1">
                <input
                  type="text"
                  value={tempName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  onBlur={handleNameBlur}
                  onKeyDown={handleNameKeyDown}
                  autoFocus
                  className={`w-full rounded border px-2 py-1 text-sm text-foreground placeholder:text-muted-foreground focus:text-foreground focus:outline-none focus:ring-2 ${
                    nameError
                      ? 'border-red-300 bg-red-50 focus:ring-red-500'
                      : 'border-blue-300 bg-background focus:ring-blue-500'
                  }`}
                />

                {nameError && (
                  <div className="flex items-center gap-2">
                    <p className="text-xs text-red-600">{nameError}</p>
                    <button onClick={handleAutoFix} className="text-xs font-medium text-blue-600 hover:text-blue-700">
                      Auto-fix
                    </button>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">Press Enter to save, Esc to cancel</p>
              </div>
            ) : (
              <div>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="w-full truncate text-left text-sm font-medium text-foreground hover:text-primary"
                  title={`${file.name} (click to edit)`}>
                  {file.name}
                </button>
                {file.mimeType && (
                  <p className="truncate text-xs text-muted-foreground">{file.mimeType.split('/')[1]?.toUpperCase()}</p>
                )}
              </div>
            )}
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Folder className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
          <span className="truncate" title={file.parentName}>
            {file.parentName}
          </span>
        </div>
      </td>
      <td className="px-4 py-3">
        <select
          value={file.contentType}
          onChange={(e) =>
            onUpdate(file.id, {
              contentType: e.target.value as 'video' | 'short',
            })
          }
          className={`rounded-md border px-2 py-1 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            file.inferred.contentType
              ? 'border-yellow-200 bg-yellow-50 text-yellow-800'
              : 'border-border bg-muted/50 text-foreground'
          }`}
          title={file.inferred.contentType ? 'Auto-detected from folder name' : 'Manually set'}>
          <option value="video">Video</option>
          <option value="short">Short</option>
        </select>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <HardDrive className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
          <span>{file.size}</span>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Calendar className="h-3.5 w-3.5 flex-shrink-0 text-muted-foreground" />
          <span>{formatDate(file.modifiedTime)}</span>
        </div>
      </td>
      <td className="px-4 py-3">
        <input
          type="text"
          value={file.playlistName || ''}
          onChange={(e) =>
            onUpdate(file.id, {
              playlistName: e.target.value || null,
            })
          }
          placeholder="None"
          className={`w-full rounded-md border px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            file.inferred.playlistName && file.playlistName
              ? 'border-yellow-200 bg-yellow-50 text-yellow-800 placeholder-yellow-600'
              : 'border-border bg-background text-foreground placeholder:text-muted-foreground'
          }`}
          title={file.inferred.playlistName ? 'Auto-detected from folder name' : 'Manually set'}
        />
      </td>
      <td className="px-4 py-3">
        <button
          onClick={() => onRemove(file.id)}
          className="rounded p-1 transition-colors hover:bg-muted"
          title="Remove file">
          <X className="h-4 w-4 text-muted-foreground" />
        </button>
      </td>
    </tr>
  );
}
