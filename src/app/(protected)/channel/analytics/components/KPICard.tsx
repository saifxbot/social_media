import { TrendingUp, TrendingDown } from 'lucide-react';

interface KPICardProps {
  title: string;
  value: string | number;
  delta: number;
  suffix?: string;
  icon?: React.ReactNode;
}

export function KPICard({ title, value, delta, suffix = '', icon }: KPICardProps) {
  const isPositive = delta >= 0;
  const formattedValue = typeof value === 'number' ? value.toLocaleString() : value;

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-sm transition-shadow hover:shadow-md">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <p className="min-w-0 flex-1 break-words text-sm text-muted-foreground">{title}</p>
        {icon && <div className="shrink-0 text-muted-foreground">{icon}</div>}
      </div>

      {/* Value + Delta */}
      <div className="flex flex-wrap items-end gap-2">
        <p className="break-all text-3xl leading-tight text-foreground">
          {formattedValue}
          {suffix && <span className="ml-1 text-lg text-muted-foreground">{suffix}</span>}
        </p>

        {/* <div
          className={`flex items-center gap-1 text-sm whitespace-nowrap ${isPositive ? 'text-green-600' : 'text-red-600'
            }`}
        >
          {isPositive ? (
            <TrendingUp className="w-4 h-4" />
          ) : (
            <TrendingDown className="w-4 h-4" />
          )}

          <span>{Math.abs(delta)}%</span>
        </div> */}
      </div>
    </div>
  );
}
