import React from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar, AmanahTypography } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';
import { AmanahImage } from '../amanah-media/AmanahImage';

export interface AmanahFriendCardProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  username?: string | null;
  avatar?: string | null;
  coverPhoto?: string | null;
  profileHref?: string;
  bio?: React.ReactNode;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  error?: React.ReactNode;
  actions?: React.ReactNode;
}

export function AmanahFriendCard({
  name,
  username,
  avatar,
  coverPhoto,
  profileHref,
  bio,
  meta,
  badge,
  error,
  actions,
  className,
  ...props
}: AmanahFriendCardProps) {
  const identity = (
    <>
      <AmanahTypography variant="title" className="truncate">
        {name}
      </AmanahTypography>
      {username && (
        <AmanahTypography variant="caption" muted className="truncate">
          @{username}
        </AmanahTypography>
      )}
    </>
  );
  return (
    <AmanahCard {...props} variant="outlined" className={cn('group flex h-full flex-col overflow-hidden', className)}>
      <div className="relative h-20 bg-[var(--amanah-primary-soft)]">
        <AmanahImage
          src={coverPhoto}
          alt=""
          variant="cover"
          className="absolute inset-0 h-full w-full object-cover text-transparent"
        />
        {badge && <div className="absolute end-3 top-3">{badge}</div>}
      </div>
      <div className="flex flex-1 flex-col p-4 pt-0">
        <div className="-mt-8 mb-5 flex min-w-0 items-end gap-3">
          {profileHref ? (
            <Link href={profileHref}>
              <AmanahAvatar
                name={name}
                src={avatar}
                alt=""
                size="large"
                className="h-16 w-16 overflow-hidden bg-[var(--amanah-surface-raised)] ring-2 ring-[var(--amanah-surface)]"
              />
            </Link>
          ) : (
            <AmanahAvatar
              name={name}
              src={avatar}
              alt=""
              size="large"
              className="h-16 w-16 overflow-hidden bg-[var(--amanah-surface-raised)] ring-2 ring-[var(--amanah-surface)]"
            />
          )}
          <div className="relative top-2 min-w-0 flex-1 pb-1">
            {profileHref ? (
              <Link href={profileHref} className="block hover:text-[var(--amanah-primary)]">
                {identity}
              </Link>
            ) : (
              identity
            )}
          </div>
        </div>
        {meta && (
          <AmanahTypography variant="metadata" muted>
            {meta}
          </AmanahTypography>
        )}
        {bio && (
          <AmanahTypography variant="caption" muted className="mt-3 line-clamp-2">
            {bio}
          </AmanahTypography>
        )}
        {error && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg bg-[var(--amanah-accent-red-soft)] p-2 text-xs text-[var(--amanah-accent-red)]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {actions && (
          <div className="mt-auto flex items-center gap-2 border-t border-[var(--amanah-border)] pt-4 [&_button]:min-w-0 [&_button]:whitespace-nowrap">
            {actions}
          </div>
        )}
      </div>
    </AmanahCard>
  );
}
