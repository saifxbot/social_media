'use client';

import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahTypography } from '../AmanahPrimitives';

export interface ProfileIntroItem {
  label: string;
  value?: React.ReactNode;
  icon?: LucideIcon | React.ComponentType<{ className?: string }>;
  isLink?: boolean;
  href?: string;
}

export interface AmanahProfileIntroProps extends React.HTMLAttributes<HTMLDivElement> {
  bio?: string | null;
  items: ProfileIntroItem[];
  title?: string;
  className?: string;
}

export function AmanahProfileIntro({
  bio,
  items,
  title = 'Intro',
  className,
  ...props
}: AmanahProfileIntroProps) {
  const visibleItems = items.filter((item) => Boolean(item.value));

  if (!bio && visibleItems.length === 0) return null;

  return (
    <div
      {...props}
      className={cn(
        'rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-6 shadow-[var(--amanah-shadow-1)] text-start',
        className,
      )}>
      {title && (
        <AmanahTypography as="h3" variant="title" className="mb-3 font-semibold text-[var(--amanah-text)]">
          {title}
        </AmanahTypography>
      )}

      {bio && (
        <p className="mb-4 whitespace-pre-wrap break-words border-b border-[var(--amanah-border)] pb-4 text-sm italic text-[var(--amanah-text-muted)] [overflow-wrap:anywhere]">
          &ldquo;{bio}&rdquo;
        </p>
      )}

      {visibleItems.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item, index) => {
            const Icon = item.icon;
            const targetHref = item.href ?? (typeof item.value === 'string' && item.value.startsWith('http') ? item.value : `https://${item.value}`);
            return (
              <div key={`${item.label}-${index}`} className="flex min-w-0 items-center gap-3 text-sm text-[var(--amanah-text)]">
                {Icon && <Icon className="h-5 w-5 shrink-0 text-[var(--amanah-text-muted)]" />}
                <span className="min-w-0 truncate">
                  {item.isLink ? (
                    <a
                      href={targetHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--amanah-primary)] hover:underline">
                      {item.value}
                    </a>
                  ) : (
                    <span>{item.value}</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
