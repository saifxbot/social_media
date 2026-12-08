'use client';

import { UserSummaryAfterSetUp } from '@/types/definitions';
import { AmanahAvatar, useAmanahPoster } from '@/components/shared/amanah';
import { cn } from '@/lib/cn';

/**
 * The other party's avatar, falling back to their initial. Kept local to the inbox so
 * the size/ring treatment stays consistent between the thread rows and the chat header.
 * The photo is shown only once it has loaded: a failed one would otherwise render the
 * brand-mark fallback, which is too large for the small corner badge and looks broken.
 */
export function ChatAvatar({ user, className }: { user: UserSummaryAfterSetUp; className?: string }) {
  const photo = useAmanahPoster(user.profilePhoto);

  return (
    <AmanahAvatar src={photo} name={user.name ?? '?'} className={cn('h-11 w-11 ring-1 ring-border/60', className)} />
  );
}
