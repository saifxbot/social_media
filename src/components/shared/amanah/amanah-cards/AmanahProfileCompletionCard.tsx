'use client';

import React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { AmanahTypography } from '../AmanahPrimitives';

export interface ProfileChecklistItem {
  id: string;
  label: string;
  completed: boolean;
  href?: string;
  onClick?: () => void;
}

export interface AmanahProfileCompletionCardProps extends React.HTMLAttributes<HTMLDivElement> {
  percentage: number;
  items?: ProfileChecklistItem[];
  title?: string;
  className?: string;
}

export function AmanahProfileCompletionCard({
  percentage,
  items = [],
  title,
  className,
  ...props
}: AmanahProfileCompletionCardProps) {
  const t = useTranslations('feed');
  const heading = title ?? t('completeYourProfile');
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (Math.min(100, Math.max(0, percentage)) / 100) * circumference;

  return (
    <div
      {...props}
      className={cn(
        'w-full rounded-[var(--amanah-radius-media)] border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-5 shadow-[var(--amanah-shadow-1)] text-[var(--amanah-text)]',
        className,
      )}>
      <AmanahTypography as="h3" variant="title" className="mb-4 font-semibold text-center sm:text-start">
        {heading}
      </AmanahTypography>

      {/* Circular Progress Gauge */}
      <div className="mb-3 flex justify-center">
        <div className="relative h-[120px] w-[120px]">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="var(--amanah-gray-4, #E5E7EB)"
              strokeWidth="8"
            />
            <circle
              cx="50"
              cy="50"
              r={radius}
              fill="none"
              stroke="var(--amanah-primary, #5fa0fa)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-[stroke-dashoffset] duration-700 ease-out"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-2xl font-bold tracking-tight text-[var(--amanah-text)]">
              {percentage}%
            </span>
          </div>
        </div>
      </div>

      <div className="mb-4 flex justify-between px-6 text-xs text-[var(--amanah-text-muted)] font-medium">
        <span>00</span>
        <span>100</span>
      </div>

      <p className="mb-5 text-center text-xs text-[var(--amanah-text-muted)]">
        {t('profilePercentComplete', { percentage })}
      </p>

      {/* Checklist Items */}
      {items.length > 0 && (
        <div className="space-y-2 border-t border-[var(--amanah-border)] pt-4">
          {items.map((item) => {
            const isClickable = Boolean(item.onClick || item.href);
            const content = (
              <div
                key={item.id}
                onClick={item.onClick}
                className={cn(
                  'flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors',
                  isClickable && 'cursor-pointer hover:bg-[var(--amanah-surface-raised)]',
                  item.completed
                    ? 'text-[var(--amanah-text-muted)]'
                    : 'text-[var(--amanah-text)] font-medium',
                )}>
                <span className="truncate">{item.label}</span>
                <span
                  className={cn(
                    'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border',
                    item.completed
                      ? 'border-[var(--amanah-accent-green)] bg-[var(--amanah-accent-green)] text-white'
                      : 'border-[var(--amanah-border)] bg-[var(--amanah-surface-raised)]',
                  )}>
                  {item.completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
              </div>
            );

            return item.href ? (
              <Link key={item.id} href={item.href} className="block">
                {content}
              </Link>
            ) : (
              <React.Fragment key={item.id}>{content}</React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
