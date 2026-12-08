'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { AmanahBadge } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';

export interface AmanahSponsoredCardProps {
  name: string;
  image: string;
  url?: string;
  className?: string;
  /** Overrides the image height (defaults to h-20). */
  imageClassName?: string;
  /** Hide the overlaid "Sponsored" badge when the surrounding section is already labelled. */
  showBadge?: boolean;
}

export function AmanahSponsoredCard({
  name,
  image,
  url,
  className,
  imageClassName,
  showBadge = true,
}: AmanahSponsoredCardProps) {
  const tFeed = useTranslations('feed');
  const tDiscover = useTranslations('discover');
  const content = (
    <AmanahCard variant="interactive" className={cn('group relative border border-[var(--amanah-border)]', className)}>
      <Image
        src={image}
        alt={name}
        width={260}
        height={80}
        sizes="260px"
        className={cn(
          'h-20 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]',
          imageClassName,
        )}
      />
      {(showBadge || url) && (
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/70 to-transparent px-3 pb-2 pt-8">
          {showBadge ? (
            <AmanahBadge className="bg-white/90 text-neutral-800">{tFeed('sponsored')}</AmanahBadge>
          ) : (
            <span />
          )}
          {url && <ExternalLink className="h-3.5 w-3.5 text-white" aria-hidden="true" />}
        </div>
      )}
    </AmanahCard>
  );

  if (!url) return content;

  return (
    <Link
      href={url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      aria-label={tDiscover('visitSponsor', { name })}
      className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)] focus-visible:ring-offset-2">
      {content}
    </Link>
  );
}
