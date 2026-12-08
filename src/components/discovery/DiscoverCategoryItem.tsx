'use client';

import { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { AmanahChip, AmanahIcon } from '@/components/shared/amanah';

export interface DiscoverCategoryItemProps {
  label: string;
  icon: ReactNode;
  color: string;
  selected?: boolean;
  onSelect?: () => void;
  className?: string;
}

export function DiscoverCategoryItem({
  label,
  icon,
  color,
  selected = false,
  onSelect,
  className,
}: DiscoverCategoryItemProps) {
  return (
    <AmanahChip
      selected={selected}
      onClick={onSelect}
      className={cn(
        'group flex h-auto min-h-0 flex-col items-center justify-start gap-2.5 border-none bg-transparent p-0 text-xs transition-transform duration-200 hover:scale-105 focus-visible:rounded-full',
        selected ? 'opacity-100' : 'opacity-85 hover:opacity-100',
        className,
      )}>
      <span
        className={cn(
          'flex h-12 w-12 items-center justify-center rounded-full border-none transition-all duration-200 [box-shadow:none]',
          color || 'bg-[var(--amanah-surface-raised)] text-[var(--amanah-primary)]',
          selected
            ? 'scale-105 bg-[var(--amanah-surface)] ring-2 ring-[var(--amanah-primary)]'
            : 'ring-1 ring-border/10 hover:ring-[var(--amanah-border)]',
        )}>
        <AmanahIcon size={20}>{icon}</AmanahIcon>
      </span>
      <span
        title={label}
        className={cn(
          'line-clamp-2 w-full break-words text-center font-medium leading-tight',
          selected && 'text-primary',
        )}>
        {label}
      </span>
    </AmanahChip>
  );
}
