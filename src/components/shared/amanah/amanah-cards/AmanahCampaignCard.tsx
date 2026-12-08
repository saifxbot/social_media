import React from 'react';
import { cn } from '@/lib/cn';
import { AmanahBadge, AmanahTypography } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';

export interface AmanahCampaignCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  name: React.ReactNode;
  objective?: React.ReactNode;
  status?: 'ACTIVE' | 'PAUSED' | 'DRAFT' | 'COMPLETED' | string;
  budget?: React.ReactNode;
  spent?: React.ReactNode;
  impressions?: React.ReactNode;
  clicks?: React.ReactNode;
  action?: React.ReactNode;
}

export function AmanahCampaignCard({
  name,
  objective,
  status = 'DRAFT',
  budget,
  spent,
  impressions,
  clicks,
  action,
  className,
  ...props
}: AmanahCampaignCardProps) {
  const active = status === 'ACTIVE';
  return (
    <AmanahCard {...props} variant="outlined" className={cn('p-5', className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <AmanahTypography variant="title" className="truncate">
            {name}
          </AmanahTypography>
          {objective && (
            <AmanahTypography variant="caption" muted className="mt-1">
              {objective}
            </AmanahTypography>
          )}
        </div>
        <AmanahBadge variant={active ? 'success' : 'neutral'}>{status}</AmanahBadge>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          ['Budget', budget],
          ['Spent', spent],
          ['Impressions', impressions],
          ['Clicks', clicks],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <dt className="text-[11px] text-[var(--amanah-text-muted)]">{label}</dt>
            <dd className="mt-1 text-sm font-semibold text-[var(--amanah-text)]">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {action && <div className="mt-5 border-t border-[var(--amanah-border)] pt-4">{action}</div>}
    </AmanahCard>
  );
}
