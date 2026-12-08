'use client';

import { AlertTriangle, Inbox, LoaderCircle, SearchX, ShieldAlert } from 'lucide-react';

type AsyncStateVariant = 'loading' | 'empty' | 'error' | 'forbidden' | 'not-found';

interface AsyncStateProps {
  variant: AsyncStateVariant;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

const defaults: Record<AsyncStateVariant, { title: string; message: string }> = {
  loading: { title: 'Loading', message: 'Please wait while we load your data.' },
  empty: { title: 'Nothing here yet', message: 'There are no items to display.' },
  error: { title: 'Unable to load data', message: 'Please try again.' },
  forbidden: { title: 'Access denied', message: 'You do not have permission to view this content.' },
  'not-found': { title: 'Not found', message: 'This content is unavailable or no longer exists.' },
};

const icons = {
  loading: LoaderCircle,
  empty: Inbox,
  error: AlertTriangle,
  forbidden: ShieldAlert,
  'not-found': SearchX,
};

export function AsyncState({ variant, title, message, actionLabel = 'Try again', onAction }: AsyncStateProps) {
  const Icon = icons[variant];
  const copy = defaults[variant];
  const canRetry = variant === 'error' && onAction;

  return (
    <div
      className="flex min-h-48 flex-col items-center justify-center gap-3 px-6 py-10 text-center"
      role={variant === 'error' || variant === 'forbidden' ? 'alert' : undefined}>
      <Icon
        className={`h-8 w-8 ${
          variant === 'loading' ? 'animate-spin text-blue-400' : variant === 'error' ? 'text-red-400' : 'text-gray-400'
        }`}
      />
      <div className="space-y-1">
        <h2 className="font-medium text-white">{title ?? copy.title}</h2>
        <p className="max-w-md text-sm text-gray-400">{message ?? copy.message}</p>
      </div>
      {canRetry && (
        <button
          type="button"
          onClick={onAction}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
