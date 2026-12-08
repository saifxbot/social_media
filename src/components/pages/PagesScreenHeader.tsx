'use client';

import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import { NotificationBellButton, MessageButton, ProfileIconDropdown, SettingsButton, SupportButton,} from '@/components/shared/layouts';
import { Search } from 'lucide-react';
import { AmanahInput } from '@/components/shared/amanah';

type PagesScreenHeaderProps = {
  title?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
};

export function PagesScreenHeader({ title, searchPlaceholder, searchValue, onSearchChange }: PagesScreenHeaderProps) {
  const trailing = (
    <>
      <SettingsButton />
      <SupportButton />
      <NotificationBellButton />
      <MessageButton />
      <ThemeSwitch />
      <ProfileIconDropdown />
    </>
  );

  if (!searchPlaceholder) {
    return <DashboardNavbar title={title} trailing={trailing} />;
  }

  return (
    <DashboardNavbar
      title={title}
      actions={
        <AmanahInput
          type="search"
          value={searchValue ?? ''}
          onChange={(e) => onSearchChange?.(e.target.value)}
          placeholder={searchPlaceholder}
          leadingElement={<Search className="h-4 w-4 text-muted-foreground" />}
          className="!min-h-10 !rounded-full"
        />
      }
      trailing={trailing}
    />
  );
}

function formatLastActive(date: string, t: (key: string, values?: Record<string, number>) => string): string {
  const diffMs = Date.now() - new Date(date).getTime();
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return t('lastActiveJustNow');
  if (hours < 24) return t('lastActiveHours', { count: hours });
  const days = Math.floor(hours / 24);
  return t('lastActiveDays', { count: days });
}

export { formatLastActive };
