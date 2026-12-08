'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

export interface SponsoredCardProps {
  name: string;
  image: string;
  url?: string;
}

export function SponsoredCard({ name, image, url }: SponsoredCardProps) {
  const t = useTranslations('discover');
  const content = (
    <Image
      src={image}
      alt={name}
      width={260}
      height={64}
      sizes="260px"
      className="h-16 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
    />
  );

  if (!url) {
    return <div className="group overflow-hidden rounded-xl bg-muted">{content}</div>;
  }

  return (
    <Link
      href={url}
      target="_blank"
      rel="noopener noreferrer sponsored"
      aria-label={t('visitSponsor', { name })}
      className="group block overflow-hidden rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
      {content}
    </Link>
  );
}
