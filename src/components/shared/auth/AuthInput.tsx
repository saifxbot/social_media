import { forwardRef, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export const authInputLabelClass = 'mb-1.5 block px-4 text-xs font-normal text-[#8e8e93]';
export const authInputClass =
  'h-[52px] w-full min-w-0 rounded-lg border border-transparent bg-[#f0f0f0] px-4 text-base text-black outline-none placeholder:text-[#8e8e93] focus:border-[#5fa0fa] focus:ring-2 focus:ring-[#5fa0fa]/20 dark:border-[#d1d1d6] dark:bg-[#424d5b] dark:text-white';

type AuthInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  containerClassName?: string;
  inputClassName?: string;
  endAdornment?: ReactNode;
  helperText?: ReactNode;
};

export const AuthInput = forwardRef<HTMLInputElement, AuthInputProps>(
  ({ label, error, containerClassName, inputClassName, endAdornment, helperText, id, ...inputProps }, ref) => (
    <div className={containerClassName}>
      <label htmlFor={id} className={authInputLabelClass}>
        {label}
      </label>
      <div className="relative">
        <input
          {...inputProps}
          id={id}
          ref={ref}
          className={cn(authInputClass, endAdornment && 'pr-12', inputClassName)}
        />
        {endAdornment}
      </div>
      {error ? <p className="mt-1 text-xs font-medium text-red-500">{error}</p> : helperText}
    </div>
  ),
);

AuthInput.displayName = 'AuthInput';
