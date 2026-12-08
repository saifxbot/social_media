'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { EyeOff, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

const AGE_CONFIRMED_KEY = 'amanah:age-restricted-confirmed';

function readAgeConfirmed(): boolean {
  try {
    return sessionStorage.getItem(AGE_CONFIRMED_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberAgeConfirmed() {
  try {
    sessionStorage.setItem(AGE_CONFIRMED_KEY, '1');
  } catch {
    // Storage unavailable (private mode etc.): the viewer just confirms again next time.
  }
}

/**
 * Applies the admin-set playback policy (Video.isAgeRestricted / isSensitive) in front
 * of a player. The player (children) only mounts once every gate is passed, so nothing
 * autoplays behind the overlay. Age confirmation lasts for the browser session; the
 * sensitive-content blur is per video and comes back on the next one.
 */
export function VideoPolicyGate({
  policy,
  thumbnail,
  className,
  children,
}: {
  policy: Partial<VideoPolicy>;
  /** Shown blurred behind the overlays. */
  thumbnail?: string | null;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations('videos');
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => setAgeConfirmed(readAgeConfirmed()), []);

  const ageGate = policy.ageGate ?? 'NONE';
  const needsAgeConfirm = ageGate === 'CONFIRM' && !ageConfirmed;
  const needsReveal = !!policy.isSensitive && !revealed;

  if (ageGate !== 'BLOCKED' && !needsAgeConfirm && !needsReveal) return children;

  let icon = <EyeOff className="h-7 w-7" />;
  let title = t('sensitiveTitle');
  let description = t('sensitiveDesc');
  let action: { label: string; onClick: () => void } | null = {
    label: t('sensitiveReveal'),
    onClick: () => setRevealed(true),
  };

  if (ageGate === 'BLOCKED') {
    icon = <ShieldAlert className="h-7 w-7" />;
    title = t('ageRestrictedTitle');
    description = t('ageRestrictedBlockedDesc');
    action = null;
  } else if (needsAgeConfirm) {
    icon = <ShieldAlert className="h-7 w-7" />;
    title = t('ageRestrictedTitle');
    description = t('ageRestrictedConfirmDesc');
    action = {
      label: t('ageRestrictedConfirm'),
      onClick: () => {
        rememberAgeConfirmed();
        setAgeConfirmed(true);
      },
    };
  }

  return (
    <div className={cn('relative aspect-video w-full overflow-hidden rounded-lg bg-black', className)}>
      {thumbnail && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbnail}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl"
        />
      )}
      <div className="absolute inset-0 flex select-none flex-col items-center justify-center bg-black/70 p-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20">
          {icon}
        </div>
        <h3 className="text-lg font-semibold tracking-tight text-white sm:text-xl">{title}</h3>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">{description}</p>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 active:scale-95">
            {action.label}
          </button>
        )}
      </div>
    </div>
  );
}
