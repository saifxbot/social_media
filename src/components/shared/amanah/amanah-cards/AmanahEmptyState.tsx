'use client';

import React from 'react';
import { cn } from '@/lib/cn';
import { AmanahButton } from '../amanah-buttons/AmanahButton';
import { AmanahTypography } from '../AmanahPrimitives';

import Link from 'next/link';

export interface AmanahEmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actionLabel?: React.ReactNode;
  onAction?: () => void;
  actionHref?: string;
  className?: string;
}

export function AmanahEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
  className,
  ...props
}: AmanahEmptyStateProps) {
  return (
    <div
      {...props}
      className={cn(
        'flex flex-col items-center justify-center py-12 px-6 text-center max-w-md mx-auto',
        className,
      )}>
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--amanah-surface-raised)] text-[var(--amanah-text-muted)]">
          {icon}
        </div>
      )}
      <AmanahTypography as="h3" variant="heading" className="text-lg font-semibold text-[var(--amanah-text)]">
        {title}
      </AmanahTypography>
      {description && (
        <AmanahTypography variant="body" muted className="mt-2 text-sm max-w-sm">
          {description}
        </AmanahTypography>
      )}
      {actionLabel && (
        <div className="mt-5">
          {actionHref ? (
            <Link href={actionHref}>
              <AmanahButton variant="primary" size="small">
                {actionLabel}
              </AmanahButton>
            </Link>
          ) : (
            <AmanahButton variant="primary" size="small" onClick={onAction}>
              {actionLabel}
            </AmanahButton>
          )}
        </div>
      )}
    </div>
  );
}

