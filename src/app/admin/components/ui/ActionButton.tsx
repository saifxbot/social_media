interface ActionButtonProps {
  onClick: () => void;
  icon: React.ReactNode;
  variant: 'primary' | 'secondary' | 'danger' | 'warning';
  tooltip?: string;
}

export function ActionButton({ onClick, icon, variant, tooltip }: ActionButtonProps) {
  const variants = {
    primary: 'text-blue-400 hover:bg-blue-600/20',
    secondary: 'text-gray-400 hover:bg-gray-600/20',
    danger: 'text-red-400 hover:bg-red-600/20',
    warning: 'text-yellow-400 hover:bg-yellow-600/20',
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={tooltip}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-lg p-2 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400 ${variants[variant]}`}
      title={tooltip}>
      {icon}
    </button>
  );
}
