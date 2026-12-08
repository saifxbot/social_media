'use client';

import { useCallback } from 'react';
import { Image as ImageIcon, Video, PenSquare } from 'lucide-react';
import { useBusinessPageCreatePost } from '@/hooks/useBusinessPageCreatePost';
import { AmanahAvatar, AmanahButton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPagePostComposerProps = {
  pageId: string;
  pageName: string;
  pageLogo: string | null;
  onPostCreated?: () => void;
  variant?: 'feed' | 'compact';
};

export function BusinessPagePostComposer({
  pageId,
  pageName,
  pageLogo,
  onPostCreated,
  variant = 'compact',
}: BusinessPagePostComposerProps) {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const { launchCreateBusinessPagePost } = useBusinessPageCreatePost();

  const openComposer = useCallback(
    (opts?: { autoOpenUpload?: boolean; initialContent?: string }) => {
      launchCreateBusinessPagePost({
        pageId,
        pageName,
        pageLogo,
        onSuccess: onPostCreated,
        autoOpenUpload: opts?.autoOpenUpload,
        initialContent: opts?.initialContent,
      });
    },
    [launchCreateBusinessPagePost, pageId, pageName, pageLogo, onPostCreated],
  );

  if (variant === 'feed') {
    return (
      <div className="mb-4 px-1">
        <button
          type="button"
          onClick={() => openComposer()}
          className="flex w-full items-center gap-3 rounded-full border border-border/60 bg-card/80 px-5 py-3.5 shadow-sm transition-shadow hover:shadow-md">
          <AmanahAvatar name={pageName} src={pageLogo} singleInitial size="small" />
          <span className="flex-grow text-left text-sm text-muted-foreground">
            {t('shareWithFollowers')}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white">
            <PenSquare className="h-4 w-4" />
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border/50 bg-card/60 p-4">
      <button type="button" onClick={() => openComposer()} className="mb-3 flex w-full items-center gap-3 text-left">
        <AmanahAvatar name={pageName} src={pageLogo} singleInitial />
        <span className="text-sm text-muted-foreground">{t('shareWithFollowers')}</span>
      </button>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/30 pt-3">
        <AmanahButton
          variant="ghost"
          size="small"
          onClick={() => openComposer({ autoOpenUpload: true })}
          leadingIcon={<ImageIcon className="h-4 w-4" />}>
          {tCommon('photo')}
        </AmanahButton>
        <AmanahButton
          variant="ghost"
          size="small"
          onClick={() => openComposer({ autoOpenUpload: true })}
          leadingIcon={<Video className="h-4 w-4" />}>
          {tCommon('video')}
        </AmanahButton>
        <AmanahButton
          variant="primary"
          size="small"
          onClick={() => openComposer()}
          leadingIcon={<PenSquare className="h-4 w-4" />}
          className="ml-auto">
          {t('createPost')}
        </AmanahButton>
      </div>
    </div>
  );
}
