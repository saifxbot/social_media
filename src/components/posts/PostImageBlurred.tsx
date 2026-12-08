'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { GetVisualMedia } from '@/types/definitions';

interface PostImageBlurredProps {
  visualMedia: GetVisualMedia;
  alt?: string;
  className?: string;
}

/**
 * Plan B++: Post image component with permanent blur for NSFW content
 * - If isBlurred=false: Shows original image
 * - If isBlurred=true: Shows blurred image with overlay (NO unblur option)
 */
export default function PostImageBlurred({
  visualMedia,
  alt,
  className = 'w-full rounded-lg',
}: PostImageBlurredProps) {
  const t = useTranslations('posts');
  const { url, isBlurred } = visualMedia;
  const resolvedAlt = alt ?? t('postImageAlt');

  if (!isBlurred) {
    // Normal image - full quality
    return <Image src={url} alt={resolvedAlt} width={600} height={400} className={className} unoptimized />;
  }

  // PERMANENT BLUR - No unblur option (Islamic platform)
  return (
    <div className="relative w-full">
      <Image src={url} alt={t('moderatedContentAlt')} width={600} height={400} className={className} unoptimized />

      {/* Permanent overlay - NOT clickable, NO unblur */}
      <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50">
        <div className="max-w-sm p-4 text-center text-white">
          <svg
            className="mx-auto mb-2 h-12 w-12"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <p className="text-lg font-semibold">{t('contentModerated')}</p>
          <p className="mt-2 text-sm text-gray-300">{t('contentModeratedDescription')}</p>
        </div>
      </div>
    </div>
  );
}
