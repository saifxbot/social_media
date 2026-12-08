'use client';

import { useCreatePostModal } from '@/hooks/useCreatePostModal';
import { useCallback } from 'react';
import { Mic, ArrowUp, Link2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function CreatePostModalLauncher({ hideMediaUpload }: { hideMediaUpload?: boolean } = {}) {
  const t = useTranslations('posts');
  const { launchCreatePost } = useCreatePostModal();
  const launchCreatePostClosed = useCallback(
    () => launchCreatePost({ hideMediaUpload }),
    [launchCreatePost, hideMediaUpload],
  );

  const [titleLine1, titleLine2] = t('launcherTitle').split('\n');

  return (
    <div className="mb-2 px-2 py-3">
      <h2 className="mb-5 text-4xl font-bold leading-tight tracking-tight text-foreground">
        {titleLine1}
        <br />
        {titleLine2}
      </h2>
      <button
        onClick={launchCreatePostClosed}
        className="flex w-full items-center gap-3 rounded-full border border-border/60 bg-white/80 px-5 py-3.5 shadow-sm backdrop-blur-sm transition-shadow hover:shadow-md dark:bg-card/80">
        <Link2 className="h-4 w-4 shrink-0 text-muted-foreground/60" />
        <span className="flex-grow text-left text-sm text-muted-foreground/60">{t('launcherPlaceholder')}</span>
        <Mic className="h-4 w-4 shrink-0 text-muted-foreground/60" />
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary">
          <ArrowUp className="h-3.5 w-3.5 text-white" />
        </span>
      </button>
    </div>
  );
}
