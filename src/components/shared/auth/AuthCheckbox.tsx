'use client';

import { KeyboardEvent, ReactNode, useCallback } from 'react';
import { Check } from 'lucide-react';

type AuthCheckboxProps = {
  checked: boolean;
  onChange: () => void;
  label: ReactNode;
  ariaLabel?: string;
};

/**
 * A checkbox for the sign-in / sign-up form's "Remember me" and terms-agreement
 * rows. Previously a toggle switch — a checkbox reads more clearly here since
 * these aren't live settings, they're one-time confirmations for this submission.
 */
export function AuthCheckbox({ checked, onChange, label, ariaLabel }: AuthCheckboxProps) {
  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLSpanElement>) => {
      if (event.key === 'Enter' || event.key === ' ') onChange();
    },
    [onChange],
  );

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        aria-label={ariaLabel}
        onClick={onChange}
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors ${
          checked
            ? 'border-[#5fa0fa] bg-[#5fa0fa]'
            : 'border-[#d1d1d6] bg-white dark:border-[#8e8e93] dark:bg-[#424d5b]'
        }`}>
        {checked && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
      </button>
      <span
        role="button"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onClick={onChange}
        className="cursor-pointer select-none text-base">
        {label}
      </span>
    </div>
  );
}
