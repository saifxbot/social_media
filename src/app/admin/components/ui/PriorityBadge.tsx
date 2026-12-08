interface PriorityBadgeProps {
  priority: 'high' | 'medium' | 'low';
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const styles = {
    high: 'bg-red-600/20 text-red-400 border-red-600/30',
    medium: 'bg-yellow-600/20 text-yellow-400 border-yellow-600/30',
    low: 'bg-green-600/20 text-green-400 border-green-600/30',
  };

  return <span className={`rounded-full border px-3 py-1 text-xs capitalize ${styles[priority]}`}>{priority}</span>;
}
