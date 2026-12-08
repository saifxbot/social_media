import React from 'react';
import { cn } from '@/lib/cn';
import { AmanahTypography } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';

export interface AmanahBusinessStatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  label: React.ReactNode;
  value: React.ReactNode;
  change?: React.ReactNode;
  icon?: React.ReactNode;
}

export function AmanahBusinessStatCard({
  label,
  value,
  change,
  icon,
  className,
  ...props
}: AmanahBusinessStatCardProps) {
  return (
    <AmanahCard {...props} variant="outlined" className={cn('flex items-start gap-4 p-5', className)}>
      {icon && (
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--amanah-primary-soft)] text-[var(--amanah-primary)]">
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <AmanahTypography variant="caption" muted>
          {label}
        </AmanahTypography>
        <p className="mt-1 text-2xl font-semibold text-[var(--amanah-text)]">{value}</p>
        {change && (
          <AmanahTypography variant="metadata" muted className="mt-1">
            {change}
          </AmanahTypography>
        )}
      </div>
    </AmanahCard>
  );
}
