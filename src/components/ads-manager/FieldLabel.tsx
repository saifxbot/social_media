import { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { AmanahTypography } from '@/components/shared/amanah';

export function FieldLabel({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <AmanahTypography
      as="label"
      variant="label"
      className="mb-1.5 flex items-center gap-1.5 uppercase tracking-wide text-muted-foreground">
      <Icon className="h-3.5 w-3.5" />
      {children}
    </AmanahTypography>
  );
}
