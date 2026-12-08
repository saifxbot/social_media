interface DashboardActionCardProps {
  title: string;
  description: string;
  buttonText: string;
  buttonVariant?: 'primary' | 'secondary';
  onButtonClick: () => void;
}

export function DashboardActionCard({
  title,
  description,
  buttonText,
  buttonVariant = 'secondary',
  onButtonClick,
}: DashboardActionCardProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <button
        onClick={onButtonClick}
        className={`mt-3 w-full rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
          buttonVariant === 'primary'
            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
            : 'border border-border hover:bg-accent'
        }`}>
        {buttonText}
      </button>
    </div>
  );
}
