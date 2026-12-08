import { ActivityType } from '@prisma/client';
import { formatDistanceToNowStrict } from 'date-fns';
import React, { ComponentProps, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { UserSummaryAfterSetUp } from '@/types/definitions';
import { cn } from '@/lib/cn';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';
import { MoreHorizontal, Check } from 'lucide-react';
import {
  AmanahAvatar,
  AmanahButton,
  AmanahIcon,
  AmanahMenu,
  AmanahMenuItem,
  AmanahTypography,
} from '@/components/shared/amanah';

interface ActivityCardProps extends ComponentProps<'div'> {
  children: React.ReactNode;
  user: UserSummaryAfterSetUp;
  date: Date;
  type: ActivityType;
  isRead: boolean;
  /** Slot rendered below the main text (e.g. Accept/Decline buttons) */
  actions?: React.ReactNode;
  /** Slot rendered below the main text as a blockquote */
  quote?: string;
  onMarkAsRead?: () => void;
  onArchive?: () => void;
  onUnarchive?: () => void;
  isArchived?: boolean;
}

export function ActivityCard({
  children,
  user,
  date,
  type,
  isRead,
  actions,
  quote,
  onMarkAsRead,
  onArchive,
  onUnarchive,
  isArchived,
  ...rest
}: ActivityCardProps) {
  const t = useTranslations('notifications');
  const dateLocale = getDateFnsLocale(useLocale());
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleMenuToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen((v) => !v);
  };

  const handleMarkAsRead = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    onMarkAsRead?.();
  };

  return (
    <div
      className={cn(
        'group relative flex cursor-pointer gap-3 rounded-xl border-b border-[var(--amanah-border)] p-4 text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-hover)]',
        !isRead && 'bg-[var(--amanah-primary-soft)]',
      )}
      {...rest}>
      {/* Unread dot */}
      <div className="flex w-4 flex-shrink-0 items-start pt-2">
        {!isRead && <span className="h-2 w-2 rounded-full bg-[var(--amanah-primary)]" />}
      </div>

      {/* Avatar */}
      <AmanahAvatar name={user.name} src={user.profilePhoto} size="medium" />

      {/* Content */}
      <div className="min-w-0 flex-1 space-y-1">
        <AmanahTypography variant="body" className="text-sm leading-snug text-[var(--amanah-text)]">
          {children}
        </AmanahTypography>
        {quote && (
          <div className="mt-2 w-full max-w-full min-w-0 overflow-hidden rounded-xl bg-[var(--amanah-surface-muted)] p-3">
            <AmanahTypography
              variant="caption"
              className="w-full max-w-full min-w-0 break-all text-xs italic leading-relaxed text-[var(--amanah-text-muted)] [line-break:anywhere] [overflow-wrap:anywhere] line-clamp-3"
            >
              &quot;{quote}&quot;
            </AmanahTypography>
          </div>
        )}
        {actions && <div className="mt-3 flex items-center gap-3">{actions}</div>}
      </div>

      {/* Right side: time + menu */}
      <div className="flex flex-shrink-0 flex-col items-end gap-1">
        <AmanahTypography variant="caption" className="text-[11px] text-[var(--amanah-text-muted)]">
          {formatDistanceToNowStrict(date, { locale: dateLocale })}
        </AmanahTypography>
        <div className="relative" ref={menuRef}>
          <AmanahButton
            variant="ghost"
            size="small"
            onClick={handleMenuToggle}
            aria-label={t('optionsAria')}
            className="h-7 w-7 min-h-7 p-0 text-[var(--amanah-text-muted)] opacity-0 transition-opacity group-hover:opacity-100 hover:bg-[var(--amanah-hover)] hover:text-[var(--amanah-text)]">
            <AmanahIcon size={16}>
              <MoreHorizontal />
            </AmanahIcon>
          </AmanahButton>
          {menuOpen && (
            <div className="absolute right-0 top-7 z-50">
              <AmanahMenu className="w-56 rounded-xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-1.5 shadow-2xl">
                <AmanahMenuItem
                  selected={isRead}
                  trailing={isRead ? <Check className="h-4 w-4 text-[var(--amanah-primary)]" /> : null}
                  onClick={handleMarkAsRead}
                  className="rounded-lg px-3.5 py-2.5 text-sm font-medium">
                  {t('markAsRead')}
                </AmanahMenuItem>
                <AmanahMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                    if (isArchived) {
                      onUnarchive?.();
                    } else {
                      onArchive?.();
                    }
                  }}
                  className="rounded-lg px-3.5 py-2.5 text-sm font-medium">
                  {isArchived ? t('unarchive') : t('archive')}
                </AmanahMenuItem>
                <AmanahMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                  }}
                  className="rounded-lg px-3.5 py-2.5 text-sm font-medium">
                  {t('turnOff')}
                </AmanahMenuItem>
              </AmanahMenu>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
