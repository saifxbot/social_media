import { Loader2 } from 'lucide-react';
interface FileProcessingLoaderProps {
  isVisible: boolean;
  filesProcessed: number;
  totalFiles: number;
}

export default function FileProcessingLoader({ isVisible, filesProcessed, totalFiles }: FileProcessingLoaderProps) {
  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="mx-4 w-full max-w-md rounded-lg bg-card p-8 text-card-foreground shadow-2xl">
        <div className="flex flex-col items-center space-y-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
          <div className="text-center">
            <h3 className="text-lg font-semibold text-foreground">Processing Files</h3>
            <p className="mt-1 text-sm text-muted-foreground">Loading metadata from Google Drive...</p>
          </div>

          {totalFiles > 0 && (
            <div className="w-full space-y-2">
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>
                  {filesProcessed} of {totalFiles}
                </span>
                <span>{Math.round((filesProcessed / totalFiles) * 100)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-blue-600 transition-all duration-300 ease-out"
                  style={{ width: `${(filesProcessed / totalFiles) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
