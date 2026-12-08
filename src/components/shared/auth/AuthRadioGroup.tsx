import { ChangeEvent } from 'react';
import { cn } from '@/lib/cn';
import { authInputLabelClass } from './AuthInput';

type AuthRadioGroupProps = {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  containerClassName?: string;
};

/** Segmented radio choice styled to match AuthInput (same height, fill and focus ring). */
export function AuthRadioGroup({
  name,
  label,
  value,
  options,
  onChange,
  error,
  containerClassName,
}: AuthRadioGroupProps) {
  return (
    <fieldset className={containerClassName} aria-invalid={error ? true : undefined}>
      <legend className={authInputLabelClass}>{label}</legend>
      <div className="grid h-[52px] grid-cols-2 gap-1 rounded-lg bg-[#f0f0f0] p-1 dark:bg-[#424d5b]">
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'flex cursor-pointer items-center justify-center rounded-md text-base transition-colors',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#5fa0fa]/40',
              value === option.value
                ? 'bg-white font-medium text-black shadow-sm dark:bg-[#5fa0fa] dark:text-white'
                : 'text-[#8e8e93] hover:text-black dark:text-[#d1d1d6] dark:hover:text-white',
            )}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={onChange}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      {error && <p className="mt-1 text-xs font-medium text-red-500">{error}</p>}
    </fieldset>
  );
}
