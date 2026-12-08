'use client';

import React from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Camera, BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar, AmanahTypography } from '../AmanahPrimitives';
import { AmanahImage } from './AmanahImage';

export interface AmanahProfileHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  username: string;
  avatarUrl?: string | null;
  coverPhotoUrl?: string | null;
  verified?: boolean;
  followerCount?: number;
  followingCount?: number;
  subscriptionCount?: number;
  canViewSubscriptions?: boolean;
  isOwnProfile?: boolean;
  onEditCover?: () => void;
  onEditAvatar?: () => void;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function AmanahProfileHeader({
  name,
  username,
  avatarUrl,
  coverPhotoUrl,
  verified = false,
  followerCount = 0,
  followingCount = 0,
  subscriptionCount = 0,
  canViewSubscriptions = false,
  isOwnProfile = false,
  onEditCover,
  onEditAvatar,
  actions,
  children,
  className,
  ...props
}: AmanahProfileHeaderProps) {
  const tCommon = useTranslations('common');
  const tNav = useTranslations('nav');
  const tSettings = useTranslations('settings');

  return (
    <header {...props} className={cn('w-full', className)}>
      {/* Cover Photo Area */}
      <div className="relative h-48 w-full overflow-hidden rounded-[var(--amanah-radius-media)] bg-[var(--amanah-surface-raised)] sm:h-60">
        <AmanahImage
          src={coverPhotoUrl}
          alt={tSettings('coverPhotoAlt', { name })}
          variant="cover"
          className="h-full w-full object-cover"
        />

        {isOwnProfile && onEditCover && (
          <button
            type="button"
            onClick={onEditCover}
            aria-label={tSettings('editCoverPhotoAria')}
            className="absolute bottom-3 end-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/80">
            <Camera className="h-4 w-4" />
            <span className="hidden sm:inline">{tCommon('editCover')}</span>
          </button>
        )}
      </div>

      {/* Profile Details Bar */}
      <div className="min-w-0 px-4 pb-2 pt-4 sm:px-6">
        <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Avatar + User Info */}
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="relative shrink-0">
              <AmanahAvatar
                name={name}
                src={avatarUrl}
                size="large"
                className="h-16 w-16 border-4 border-[var(--amanah-bg)] text-xl shadow-[var(--amanah-shadow-1)] sm:h-20 sm:w-20"
              />
              {isOwnProfile && onEditAvatar && (
                <button
                  type="button"
                  onClick={onEditAvatar}
                  aria-label={tSettings('editAvatarAria')}
                  className="absolute bottom-0 end-0 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--amanah-primary)] text-white shadow-sm hover:opacity-90">
                  <Camera className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <AmanahTypography as="h1" variant="heading" className="min-w-0 truncate font-bold text-[var(--amanah-text)]">
                  {name}
                </AmanahTypography>
                {verified && <BadgeCheck className="h-5 w-5 shrink-0 fill-[var(--amanah-primary)] text-white" />}
              </div>
              <AmanahTypography variant="body" muted className="min-w-0 truncate">
                @{username}
              </AmanahTypography>
            </div>
          </div>

          {/* Action Buttons */}
          {actions && <div className="flex shrink-0 items-center gap-3">{actions}</div>}
        </div>

        {/* Stats: Followers | Following | Subscriptions */}
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-[var(--amanah-text)]">
          <Link href={`/${username}/followers`} className="hover:underline">
            <span className="font-semibold text-[var(--amanah-text)]">{followerCount}</span>{' '}
            <span className="text-[var(--amanah-text-muted)]">{tCommon('followers')}</span>
          </Link>
          <span className="text-[var(--amanah-border)]">|</span>
          <Link href={`/${username}/following`} className="hover:underline">
            <span className="font-semibold text-[var(--amanah-text)]">{followingCount}</span>{' '}
            <span className="text-[var(--amanah-text-muted)]">{tCommon('following')}</span>
          </Link>
          {canViewSubscriptions && (
            <>
              <span className="text-[var(--amanah-border)]">|</span>
              <Link href={`/${username}/subscriptions`} className="hover:underline">
                <span className="font-semibold text-[var(--amanah-text)]">{subscriptionCount}</span>{' '}
                <span className="text-[var(--amanah-text-muted)]">{tNav('subscriptions')}</span>
              </Link>
            </>
          )}
        </div>

        {/* Optional Intro / Additional Details */}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </header>
  );
}
