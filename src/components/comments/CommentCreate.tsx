'use client';

import { Send } from 'lucide-react';
import { useCallback, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { useCreateCommentMutations } from '@/features/comments/hooks/useCreateCommentMutations';
import { useEngagementTracking } from '@/hooks/useEngagementTracking';
// eslint-disable-next-line import/no-cycle
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { CONTENT_SOURCE, CONTENT_TYPE, type ContentSource } from '@/lib/analytics-events';
import { AmanahAvatar, AmanahButton } from '@/components/shared/amanah';
import { TextAreaWithMentionsAndHashTags } from '@/components/shared/misc';
// import { AIAssistButton } from '@/components/ai/AIAssistButton'; // temporarily disabled
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

interface CommentCreateProps {
  postId: number;
  creatorId?: string | null;
  contentSource?: ContentSource;
  pageId?: string;
  videoId?: number;
}

export function CommentCreate({
  postId,
  creatorId,
  contentSource = CONTENT_SOURCE.DIRECT_LINK,
  pageId,
  videoId,
}: CommentCreateProps) {
  const t = useTranslations('comments');
  const [content, setContent] = useState('');
  const { data: session } = useSession();
  const [currentUser] = useSessionUserData();
  const engagement = useEngagementTracking({ userId: session?.user?.id });
  const { createCommentMutation } = useCreateCommentMutations();
  const commentsEnabled = useFeatureFlag(FeatureFlagKey.COMMENTS_ENABLED);

  const handleCreate = useCallback(() => {
    createCommentMutation.mutate(
      { postId, content },
      {
        onSuccess: () => {
          setContent('');
          engagement.trackCommentSubmit({
            objectId: String(videoId ?? postId),
            objectType: videoId ? CONTENT_TYPE.VIDEO : CONTENT_TYPE.POST,
            creatorId: creatorId ?? null,
            contentSource,
            pageId,
            charCount: content.length,
            hasReplyTo: false,
          });
        },
      },
    );
  }, [content, createCommentMutation, creatorId, contentSource, engagement, pageId, postId, videoId]);

  if (!commentsEnabled) {
    return <p className="w-full py-2 text-sm text-muted-foreground">{t('commentsTurnedOff')}</p>;
  }

  return (
    <div className="w-full min-w-0" data-comment-input>
      <div className="flex w-full min-w-0 flex-wrap items-end gap-2 sm:gap-2.5">
        <div className="flex w-full min-w-0 flex-1 basis-full items-end gap-2 sm:basis-[16rem]">
          <AmanahAvatar
            name={
              currentUser?.name || currentUser?.username || session?.user?.name || session?.user?.username || t('you')
            }
            src={currentUser?.profilePhoto}
            alt=""
            size="small"
            className="mb-0.5 h-8 w-8 shrink-0 overflow-hidden bg-[var(--amanah-surface-raised)]"
          />
          <div className="min-h-8 min-w-0 flex-1 overflow-hidden text-sm leading-5">
            <TextAreaWithMentionsAndHashTags
              content={content}
              setContent={setContent}
              placeholder={t('writeCommentPlaceholder')}
              shouldFocusOnMount={false}
              onSubmit={handleCreate}
            />
          </div>
        </div>
        <div className="ms-auto flex shrink-0 items-center justify-end gap-1.5">
          {/* AI assist temporarily disabled
          <AIAssistButton content={content} onApplySuggestion={setContent} disabled={!content.trim()} />
          */}
          <AmanahButton
            type="button"
            onClick={handleCreate}
            variant="primary"
            size="small"
            disabled={content.trim() === ''}
            loading={createCommentMutation.isPending}
            aria-label={t('postComment')}
            title={t('postComment')}
            className="flex h-8 min-h-8 w-8 min-w-8 shrink-0 items-center justify-center gap-0 rounded-full !px-0 !py-0"
            leadingIcon={<Send className="h-3.5 w-3.5" aria-hidden />}
          />
        </div>
      </div>
    </div>
  );
}
