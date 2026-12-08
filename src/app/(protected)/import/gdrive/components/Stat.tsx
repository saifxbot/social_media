interface StatProps {
  label: string;
  value: number | string;
}

export function Stat({ label, value }: StatProps) {
  return (
    <div className="rounded border p-4 text-center">
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-sm text-muted-foreground">{label}</div>
    </div>
  );
}
