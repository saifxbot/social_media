'use client';

import { useTranslations } from 'next-intl';
import { GetPostBase } from '@/types/definitions';
import { AmanahAvatar, AmanahTypography } from '@/components/shared/amanah';
import { HighlightedMentionsAndHashTags } from '@/components/shared/misc';

/** Compact read-only preview of the post being quoted, shown inside the composer. */
export function QuotePreview({ post }: { post: GetPostBase }) {
  const t = useTranslations('posts');
  const name = post.user.name || post.user.username || t('amanahUser');

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--amanah-border)] p-3">
      <div className="flex items-center gap-2">
        <AmanahAvatar name={name} src={post.user.profilePhoto} size="small" />
        <AmanahTypography variant="label" className="truncate">
          {name}
        </AmanahTypography>
      </div>
      {post.content && (
        <div className="mt-2 line-clamp-4 text-sm text-[var(--amanah-text)]">
          <HighlightedMentionsAndHashTags text={post.content} />
        </div>
      )}
    </div>
  );
}
