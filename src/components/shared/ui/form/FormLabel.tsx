import { cn } from '@/lib/cn';
import React from 'react';

interface FormLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  children: React.ReactNode;
  className?: string;
}

export function FormLabel({ children, className, ...rest }: FormLabelProps) {
  return (
    <label
      {...rest}
      className={cn('mb-2 block text-[16px] font-medium leading-[12px] tracking-[0.3px] text-foreground', className)}>
      {children}
    </label>
  );
}
