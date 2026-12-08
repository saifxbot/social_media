import { HardDrive } from 'lucide-react';

interface SelectFromDriveButtonProps {
  onClick: () => void;
  isLoading?: boolean;
}

export function SelectFromDriveButton({ onClick, isLoading = false }: SelectFromDriveButtonProps) {
  return (
    <button
      onClick={onClick}
      disabled={isLoading}
      className="flex items-center gap-3 rounded-lg bg-primary px-6 py-3 text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
      <HardDrive className="h-5 w-5" />
      <span>{isLoading ? 'Loading...' : 'Select videos from Google Drive'}</span>
    </button>
  );
}
