'use client';

import Button from '@/components/shared/ui/button';

interface NSFWWarningDialogProps {
  open: boolean;
  onCancel: () => void;
  onProceed: () => void;
  predictions?: Array<{ className: string; probability: number }>;
}

export function NSFWWarningDialog({ open, onCancel, onProceed, predictions }: NSFWWarningDialogProps) {
  if (!open) return null;

  // Get the highest NSFW prediction
  const nsfwCategories = ['Porn', 'Hentai', 'Sexy'];
  const topNSFW = predictions
    ?.filter((p) => nsfwCategories.includes(p.className))
    .sort((a, b) => b.probability - a.probability)[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="mx-4 max-w-md rounded-lg border border-border bg-popover p-6 shadow-lg">
        {/* Header */}
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-full bg-orange-100 p-2 dark:bg-orange-900/30">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-orange-600 dark:text-orange-400">
              <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold">Inappropriate Content Detected</h2>
        </div>

        {/* Content */}
        <div className="mb-6 space-y-3">
          <p className="text-sm text-foreground/90">
            This image may contain inappropriate content and could violate our community guidelines.
          </p>

          {topNSFW && (
            <div className="rounded-md bg-orange-50 p-3 dark:bg-orange-900/20">
              <p className="text-xs font-medium text-orange-900 dark:text-orange-300">
                Detected: {topNSFW.className} ({(topNSFW.probability * 100).toFixed(0)}% confidence)
              </p>
            </div>
          )}

          <div className="space-y-2 text-xs text-muted-foreground">
            <p>
              <strong>Note:</strong> If you proceed, a blurred version of this image will be uploaded to protect the
              community. All users will see the blurred version.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-2">
          <Button onPress={onCancel} mode="secondary" className="flex-1">
            Cancel
          </Button>
          <Button onPress={onProceed} mode="primary" className="flex-1">
            Proceed Anyway
          </Button>
        </div>
      </div>
    </div>
  );
}
