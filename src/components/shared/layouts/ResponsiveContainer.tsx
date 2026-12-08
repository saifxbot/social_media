import { cn } from '@/lib/cn';
import React from 'react';

interface ResponsiveContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}
export function ResponsiveContainer({ children, ...rest }: ResponsiveContainerProps) {
  return (
    <div {...rest} className={cn('md:flex-2 w-full min-w-0', rest.className)}>
      {children}
    </div>
  );
}
