import { formatDistanceToNow } from 'date-fns';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';

export function formatViews(views: number) {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
  return views.toString();
}

export function timeAgo(date: string, locale?: string | null) {
  return formatDistanceToNow(new Date(date), {
    addSuffix: true,
    locale: getDateFnsLocale(locale),
  });
}
