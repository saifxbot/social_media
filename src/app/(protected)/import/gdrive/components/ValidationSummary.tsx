import { SelectedFile } from '../types';
import { validateFilename } from '../utils';
interface ValidationSummaryProps {
  files: SelectedFile[];
}

export default function ValidationSummary({ files }: ValidationSummaryProps) {
  const invalidFiles = files.filter((f) => !validateFilename(f.name).isValid);

  if (invalidFiles.length === 0) return null;

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
          <span className="text-sm font-bold text-red-600">!</span>
        </div>
        <div className="flex-1">
          <h3 className="mb-1 text-sm font-semibold text-red-900">
            {invalidFiles.length} Invalid Filename{invalidFiles.length !== 1 ? 's' : ''}
          </h3>
          <p className="mb-2 text-sm text-red-700">
            The following files have invalid names and must be fixed before importing:
          </p>
          <ul className="max-h-32 space-y-1 overflow-y-auto text-sm text-red-700">
            {invalidFiles.slice(0, 5).map((file) => {
              const error = validateFilename(file.name).error;
              return (
                <li key={file.id} className="flex items-start gap-2">
                  <span className="text-red-400">•</span>
                  <span className="flex-1">
                    <span className="font-medium">{file.name}</span>
                    {error && <span className="text-red-600"> - {error}</span>}
                  </span>
                </li>
              );
            })}
            {invalidFiles.length > 5 && (
              <li className="font-medium text-red-600">... and {invalidFiles.length - 5} more</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
