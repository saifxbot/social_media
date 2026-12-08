'use client';

import { LoaderCircle } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface AsyncActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isPending: boolean;
  pendingLabel?: string;
  children: ReactNode;
}

export function AsyncActionButton({
  isPending,
  pendingLabel = 'Processing...',
  children,
  disabled,
  className,
  type = 'button',
  ...props
}: AsyncActionButtonProps) {
  return (
    <button {...props} type={type} disabled={disabled || isPending} aria-busy={isPending} className={className}>
      {isPending ? (
        <span className="flex items-center justify-center gap-2">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          {pendingLabel}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
