'use client';

import { Repeat2 } from 'lucide-react';
import { AmanahIcon } from '@/components/shared/amanah';

/**
 * Repost control. Works like a Facebook share: clicking always opens the repost dialog
 * and never undoes a repost, so the button has no "reposted" state, only the share count.
 * A share is removed by deleting it from the profile like any other post.
 */
export function RepostButton({
  count,
  disabled,
  onClick,
  label,
}: {
  count?: number;
  disabled?: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-hover)] disabled:cursor-not-allowed disabled:opacity-40">
      <AmanahIcon size={20}>
        <Repeat2 />
      </AmanahIcon>
      {typeof count === 'number' && <span className="text-[11px] font-medium tabular-nums leading-4">{count}</span>}
    </button>
  );
}
