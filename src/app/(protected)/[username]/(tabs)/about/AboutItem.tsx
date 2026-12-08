import { SVGProps } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';

export function AboutItem({
  field,
  value,
  Icon,
  wrap = false,
}: {
  field: string;
  value: string | null;
  Icon: (props: SVGProps<SVGSVGElement>) => JSX.Element;
  /** Show long values (bio, address) in full instead of truncating to one line. */
  wrap?: boolean;
}) {
  const t = useTranslations('about');
  const displayValue = value || t('notSet');

  return (
    <div className="flex items-start gap-4 border-b border-border/40 px-5 py-3.5 transition-colors last:border-0 hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800">
        <Icon className="h-5 w-5 stroke-slate-500 dark:stroke-slate-400" />
      </div>
      <div className="min-w-0 flex-1 text-left">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{field}</p>
        <p
          className={cn(
            'mt-0.5 text-sm font-medium text-foreground',
            wrap ? 'whitespace-pre-wrap break-words leading-relaxed [overflow-wrap:anywhere]' : 'truncate',
          )}
          title={wrap ? undefined : displayValue}>
          {displayValue}
        </p>
      </div>
    </div>
  );
}
