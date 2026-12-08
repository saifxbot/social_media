import { AsyncActionButton } from '@/components/shared/ui/feedback';
import { FocusScope } from 'react-aria';
import { useEffect, useRef } from 'react';

interface ConfirmActionModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmActionModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  loading,
  onConfirm,
  onCancel,
}: ConfirmActionModalProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) cancelButtonRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
      <FocusScope contain restoreFocus autoFocus>
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-action-title"
          aria-describedby="confirm-action-description"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !loading) onCancel();
          }}
          className="max-h-[calc(100dvh-2rem)] w-full max-w-md space-y-4 overflow-y-auto rounded-xl border border-gray-800 bg-[#111111] p-4 sm:p-6">
          <h2 id="confirm-action-title" className="text-lg font-semibold text-white">
            {title}
          </h2>
          <p id="confirm-action-description" className="text-sm text-gray-400">
            {description}
          </p>

          <div className="flex flex-col-reverse gap-3 pt-4 sm:flex-row sm:justify-end">
            <button
              ref={cancelButtonRef}
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="min-h-11 rounded-lg bg-gray-800 px-4 py-2 text-gray-300 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400">
              Cancel
            </button>
            <AsyncActionButton
              onClick={onConfirm}
              isPending={Boolean(loading)}
              pendingLabel="Processing..."
              className="min-h-11 rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-300 disabled:opacity-60">
              {confirmLabel}
            </AsyncActionButton>
          </div>
        </div>
      </FocusScope>
    </div>
  );
}
