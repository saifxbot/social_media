'use client';

import { InputHTMLAttributes, ReactNode, useCallback, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { AuthInput } from './AuthInput';

type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string;
  error?: string;
  containerClassName?: string;
  helperText?: ReactNode;
};

export function PasswordInput({ label, error, containerClassName, helperText, ...inputProps }: PasswordInputProps) {
  const t = useTranslations('auth');
  const [visible, setVisible] = useState(false);
  const toggleVisibility = useCallback(() => setVisible((current) => !current), []);

  return (
    <AuthInput
      {...inputProps}
      type={visible ? 'text' : 'password'}
      label={label}
      error={error}
      helperText={helperText}
      containerClassName={containerClassName}
      endAdornment={
        <button
          type="button"
          onClick={toggleVisibility}
          className="absolute right-4 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-black transition-colors hover:text-[#5fa0fa] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fa0fa] dark:text-white"
          aria-label={visible ? t('hidePassword') : t('showPassword')}>
          {visible ? <EyeOff aria-hidden="true" className="h-5 w-5" /> : <Eye aria-hidden="true" className="h-5 w-5" />}
        </button>
      }
    />
  );
}
