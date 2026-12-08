'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahTypography } from '../AmanahPrimitives';

export interface AmanahSettingsSectionProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function AmanahSettingsSection({
  title,
  description,
  headerAction,
  children,
  className,
  ...props
}: AmanahSettingsSectionProps) {
  return (
    <section {...props} className={cn('space-y-4', className)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <AmanahTypography as="h2" variant="heading" className="font-bold text-[var(--amanah-text)]">
            {title}
          </AmanahTypography>
          {description && (
            <AmanahTypography variant="body" muted className="mt-1 text-sm text-[var(--amanah-text-muted)]">
              {description}
            </AmanahTypography>
          )}
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      <div className="rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-6 shadow-[var(--amanah-shadow-1)]">
        {children}
      </div>
    </section>
  );
}

export interface AmanahSettingsRowProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode;

  description?: React.ReactNode;
  icon?: LucideIcon | React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  divider?: boolean;
  className?: string;
}

export function AmanahSettingsRow({
  title,
  description,
  icon: Icon,
  action,
  divider = true,
  className,
  ...props
}: AmanahSettingsRowProps) {
  return (
    <div
      {...props}
      className={cn(
        'flex items-start justify-between gap-6 py-4',
        divider && 'border-b border-[var(--amanah-border)] last:border-b-0 last:pb-0 first:pt-0',
        className,
      )}>
      <div className="flex items-start gap-3.5 min-w-0">
        {Icon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--amanah-surface-raised)] text-[var(--amanah-text)]">
            <Icon className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--amanah-text)]">{title}</p>
          {description && (
            <p className="mt-0.5 text-xs text-[var(--amanah-text-muted)] leading-relaxed">{description}</p>
          )}
        </div>
      </div>

      {action && <div className="shrink-0 pt-0.5">{action}</div>}
    </div>
  );
}
