'use client';

import { useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { DateRange } from '../types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Video } from 'lucide-react';
import { getChannelImageUrl } from '@/components/channel/utils';

interface HeaderProps {
  dateRange: DateRange;
  onDateRangeChange: (range: DateRange) => void;
  name: string;
  avatar?: string | null;
  subscribersCount?: string | number;
  handle: string;
}

export function Header({ dateRange, onDateRangeChange, name, avatar, subscribersCount, handle }: HeaderProps) {
  const t = useTranslations('channels');
  const dateRanges: { value: DateRange; label: string }[] = [
    { value: '7', label: 'Last 7 days' },
    { value: '28', label: 'Last 28 days' },
    { value: '90', label: 'Last 90 days' },
  ];

  const avatarUrl = useMemo(() => getChannelImageUrl(avatar), [avatar]);

  return (
    <header className="border-b border-border bg-background px-8 py-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Avatar className="h-16 w-16 shrink-0 border border-border shadow-sm">
            {avatarUrl && (
              <AvatarImage src={avatarUrl} alt={name || 'Channel avatar'} className="h-full w-full object-cover" />
            )}
            <AvatarFallback className="bg-primary/10 text-primary">
              <Video className="h-7 w-7" aria-hidden="true" />
            </AvatarFallback>
          </Avatar>
          <div>
            <h1 className="mb-1 text-2xl font-bold text-foreground">{name}</h1>
            <div className="flex items-center gap-4 text-muted-foreground">
              <span className="text-sm">@{handle}</span>
              <span className="text-sm">
                {t('analyticsSubscribersCount', { count: subscribersCount ?? 0 })}
              </span>
            </div>
          </div>
        </div>

        {/* <div className="flex gap-2">
          {dateRanges.map((range) => (
            <button
              key={range.value}
              onClick={() => onDateRangeChange(range.value)}
              className={`px-4 py-2 rounded-lg text-sm transition-colors ${dateRange === range.value
                ? 'bg-primary'
                : 'bg-background hover:bg-primary/90'
                }`}
            >
              {range.label}
            </button>
          ))}
        </div> */}
      </div>
    </header>
  );
}
