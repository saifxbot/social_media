'use client';

import { useTranslations } from 'next-intl';
import { EyeOff, ShieldAlert } from 'lucide-react';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

/**
 * Drop-in layer for a video card's thumbnail (inside its `relative` media box):
 * blurs whatever is underneath — image or preview frame — for an age-restricted or
 * sensitive video, and labels why. The full gate (VideoPolicyGate) still applies
 * when the video is opened; this only keeps the preview itself from showing.
 */
export function VideoPolicyThumbnailOverlay({ policy }: { policy?: Partial<VideoPolicy> }) {
  const t = useTranslations('videos');
  if (!policy?.isAgeRestricted && !policy?.isSensitive) return null;

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-center gap-1.5 p-2">
        {policy.isAgeRestricted && (
          <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
            <ShieldAlert className="h-3 w-3" />
            {t('ageRestrictedBadge')}
          </span>
        )}
        {policy.isSensitive && (
          <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
            <EyeOff className="h-3 w-3" />
            {t('sensitiveBadge')}
          </span>
        )}
      </div>
    </div>
  );
}
