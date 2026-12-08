'use client';

import React, { forwardRef, useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * Figma: `Switcher` (239:12744) — 40×20 track, 20×20 knob inset 10%.
 *
 *   BG-Switcher > Default : rounded-[36.5px], border-[0.5px], bg rgba(240,240,240,.2)
 *   Knob-Icon > Knob-20   : rounded-[12px], Grays/White, shadow 1px 1px 2px -1px rgba(51,51,51,.3)
 *
 * The design only draws the OFF state, so the checked track colour and the knob
 * travel are [drv] — derived to match the primary token and the 20px geometry.
 * The light OFF track uses dedicated contrast tokens so the white knob remains visible.
 */
export interface AmanahSwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> {
  label?: React.ReactNode;
  description?: React.ReactNode;
}

export const AmanahSwitch = forwardRef<HTMLInputElement, AmanahSwitchProps>(
  ({ id, label, description, disabled, className, ...props }, ref) => {
    const generatedId = useId();
    const fieldId = id ?? `amanah-switch-${generatedId}`;
    const descriptionId = description ? `${fieldId}-description` : undefined;

    const control = (
      <span className="relative inline-block h-5 w-10 shrink-0">
        <input
          {...props}
          ref={ref}
          id={fieldId}
          type="checkbox"
          role="switch"
          disabled={disabled}
          aria-describedby={descriptionId}
          className={cn(
            'peer h-5 w-10 cursor-pointer appearance-none rounded-[36.5px] border-[0.5px]',
            'border-[var(--amanah-switch-off-border)] bg-[var(--amanah-switch-off-bg)]',
            'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-focus-ring)]',
            'checked:border-[var(--amanah-primary)] checked:bg-[var(--amanah-primary)]',
            'disabled:cursor-not-allowed disabled:opacity-50',
          )}
        />
        {/* Knob-20: 10% inset of the 20px knob box, travelling the 20px gap. */}
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute start-0 top-0 m-[2px] h-4 w-4 rounded-[12px]',
            'bg-[var(--amanah-on-primary)] shadow-[var(--amanah-shadow-knob)]',
            'transition-transform duration-200 peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5',
          )}
        />
      </span>
    );

    if (!label && !description) {
      return <span className={cn('inline-flex', className)}>{control}</span>;
    }

    return (
      <label
        htmlFor={fieldId}
        className={cn(
          'inline-flex cursor-pointer items-center gap-2 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50',
          className,
        )}>
        {control}
        <span className="min-w-0">
          {/* Figma pairs the switch with 12px/20 at 0.3px tracking (239:12749). */}
          {label && (
            <span className="block text-xs leading-5 tracking-[0.3px] text-[var(--amanah-text)]">{label}</span>
          )}
          {description && (
            <span id={descriptionId} className="mt-0.5 block text-[11px] leading-4 text-[var(--amanah-text-muted)]">
              {description}
            </span>
          )}
        </span>
      </label>
    );
  },
);
AmanahSwitch.displayName = 'AmanahSwitch';
