'use client';

import React, { useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * Figma: `BG-Tab-switcher-32px` (239:12666) + `Tab switcher-button-28px`.
 *
 *   track    : 32px tall, bg #E5E5E5, p-2, rounded-8, border-[0.5px] rgba(204,204,204,.25)
 *   selected : bg #FFF, rounded-6, px-16 py-4, border-[0.5px] #E5E5E5, label #000
 *   idle     : rounded-4, px-16 py-4, label #666
 *   label    : Roboto Medium 12px / 20 / 0.3px tracking
 *
 * Distinct from AmanahTabs — that one is underline/pill navigation. This is the
 * compact iOS-style switcher used for Sign in / Sign up.
 */
export interface AmanahSegmentedOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

export interface AmanahSegmentedControlProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  options: AmanahSegmentedOption[];
  value: string;
  onValueChange: (value: string) => void;
  label?: string;
}

export function AmanahSegmentedControl({
  options,
  value,
  onValueChange,
  label = 'View',
  className,
  ...props
}: AmanahSegmentedControlProps) {
  const baseId = useId();

  const move = (delta: number) => {
    const enabled = options.filter((o) => !o.disabled);
    const current = enabled.findIndex((o) => o.value === value);
    if (current === -1) return;
    const next = enabled[(current + delta + enabled.length) % enabled.length];
    onValueChange(next.value);
    document.getElementById(`${baseId}-${next.value}`)?.focus();
  };

  return (
    <div
      {...props}
      role="radiogroup"
      aria-label={label}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        if (event.defaultPrevented) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault();
          move(1);
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault();
          move(-1);
        }
      }}
      className={cn(
        'inline-flex items-start rounded-[var(--amanah-radius-sm)] border-[0.5px] p-0.5',
        'border-[var(--amanah-segment-track-border)] bg-[var(--amanah-segment-track)]',
        className,
      )}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            id={`${baseId}-${option.value}`}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={option.disabled}
            onClick={() => onValueChange(option.value)}
            className={cn(
              'inline-flex min-h-7 flex-col items-center justify-center px-4 py-1',
              'text-xs font-medium leading-5 tracking-[0.3px] transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
              'disabled:cursor-not-allowed disabled:opacity-50',
              selected
                ? 'rounded-[var(--amanah-radius-segment)] border-[0.5px] border-[var(--amanah-segment-track)] bg-[var(--amanah-segment-thumb)] text-[var(--amanah-segment-label-active)]'
                : 'rounded-[var(--amanah-radius-xs)] text-[var(--amanah-segment-label)]',
            )}>
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
