'use client';

import { GetComment } from '@/types/definitions';
import { memo, useEffect, useCallback, Key, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Reply, Send } from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { useSession } from 'next-auth/react';
import { Item, Section } from 'react-stately';
import { useCreateCommentMutations, useLikeUnlikeComments, useUpdateDeleteComments } from '@/features/comments';
import { QueryKey } from '@tanstack/react-query';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { ButtonNaked } from '@/components/shared/ui/button';
import { DropdownMenuButton } from '@/components/shared/ui/dropdown';
import { HighlightedMentionsAndHashTags, TextAreaWithMentionsAndHashTags } from '@/components/shared/misc';
import { AmanahAvatar, AmanahButton, AmanahCommentRow, AmanahEngagementBar } from '@/components/shared/amanah';
import { CommentReplies } from './CommentReplies';
import { ReportDialog } from '@/components/shared/report/ReportDialog';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

export const Comment = memo(
  ({
    id: commentId,
    content,
    createdAt,
    user: author,
    isOwnComment,
    isLiked,
    _count,
    repliesShown,
    setRepliesVisibility,
    queryKey,
  }: GetComment & {
    isOwnComment: boolean;
    setRepliesVisibility: (params: { commentId: number; shown: boolean }) => void;
    queryKey: QueryKey;
  }) => {
    const t = useTranslations('comments');
    const tCommon = useTranslations('common');
    const tReports = useTranslations('reports');
    const commentsEnabled = useFeatureFlag(FeatureFlagKey.COMMENTS_ENABLED);
    const numberOfLikes = _count.commentLikes;
    const numberOfReplies = _count.replies;
    const [isReplying, setIsReplying] = useState(false);
    const [reportOpen, setReportOpen] = useState(false);
    const [replyContent, setReplyContent] = useState('');
    const { data: session } = useSession();
    const [currentUser] = useSessionUserData();
    const { createReplyMutation } = useCreateCommentMutations();
    const { handleEdit, handleDelete } = useUpdateDeleteComments({ queryKey });
    const { likeComment, unLikeComment } = useLikeUnlikeComments({ queryKey });

    const searchParams = useSearchParams();
    const commentRef = useRef<HTMLDivElement>(null);
    // Highlight comment if the `commentId` is equal to the `comment-id` search param
    const shouldHighlight = searchParams?.get('comment-id') === commentId.toString();
    const replyToName = author.username || author.name || 'this comment';

    const toggleReplies = useCallback(
      () => setRepliesVisibility({ commentId, shown: !repliesShown }),
      [commentId, repliesShown, setRepliesVisibility],
    );
    const handleToggleReply = useCallback(() => {
      setIsReplying((open) => {
        if (open) setReplyContent('');
        return !open;
      });
    }, []);
    const handleCancelReply = useCallback(() => {
      setIsReplying(false);
      setReplyContent('');
    }, []);
    const handleCreateReply = useCallback(() => {
      const content = replyContent.trim();
      if (!content) return;
      createReplyMutation.mutate(
        {
          parentId: commentId,
          content,
        },
        {
          onSuccess: () => {
            setReplyContent('');
            setIsReplying(false);
            if (!repliesShown) toggleReplies();
          },
        },
      );
    }, [commentId, createReplyMutation, repliesShown, replyContent, toggleReplies]);
    const handleLikeToggle = useCallback(
      (isSelected: boolean) => (isSelected ? likeComment({ commentId }) : unLikeComment({ commentId })),
      [commentId, likeComment, unLikeComment],
    );
    const handleLikeClick = useCallback(() => handleLikeToggle(!isLiked), [handleLikeToggle, isLiked]);
    const onDropdownAction = useCallback(
      (key: Key) => {
        if (key === 'edit') {
          handleEdit({ commentId, content });
        } else {
          handleDelete({ commentId });
        }
      },
      [commentId, content, handleDelete, handleEdit],
    );

    // Show the replies if the comment to be highlighted is a reply to this comment
    useEffect(() => {
      if (shouldHighlight) commentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        const shouldOpenRepliesOnMount = searchParams?.get('comment-parent-id') === commentId.toString();
        if (shouldOpenRepliesOnMount) setRepliesVisibility({ commentId, shown: true });
      }, 1000);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <div ref={commentRef}>
        <AmanahCommentRow
          authorName={author.name || author.username || t('amanahUserFallback')}
          authorAvatar={author.profilePhoto}
          authorHref={author.username ? `/${author.username}` : undefined}
          subtitle={author.username ? `@${author.username}` : undefined}
          meta={`${formatDistanceToNowStrict(new Date(createdAt))} ago`}
          highlighted={shouldHighlight}
          actions={
            <>
              <AmanahEngagementBar
                like={{
                  count: numberOfLikes,
                  onClick: handleLikeClick,
                  label: isLiked ? t('unlikeComment') : t('likeComment'),
                }}
                liked={isLiked}
              />
              {commentsEnabled && (
                <AmanahButton
                  variant="ghost"
                  size="small"
                  onClick={handleToggleReply}
                  aria-expanded={isReplying}
                  leadingIcon={<Reply className="h-4 w-4" />}
                  className="min-h-8 px-2 text-xs">
                  {t('reply')}
                </AmanahButton>
              )}
              {isOwnComment && (
                <DropdownMenuButton
                  key={`comments-${commentId}-options`}
                  label={t('commentOptions')}
                  onAction={onDropdownAction}>
                  <Section>
                    <Item key="edit">{t('editComment')}</Item>
                    <Item key="delete">{t('deleteComment')}</Item>
                  </Section>
                </DropdownMenuButton>
              )}
              {!isOwnComment && session?.user && (
                <DropdownMenuButton
                  key={`comments-${commentId}-report`}
                  label={t('commentOptions')}
                  onAction={() => setReportOpen(true)}>
                  <Section>
                    <Item key="report">{tCommon('report')}</Item>
                  </Section>
                </DropdownMenuButton>
              )}
            </>
          }>
          <HighlightedMentionsAndHashTags text={content} shouldAddLinks />
        </AmanahCommentRow>
        {reportOpen && (
          <ReportDialog
            targetType="COMMENT"
            targetId={commentId}
            title={tReports('reportComment')}
            open={reportOpen}
            onOpenChange={setReportOpen}
          />
        )}

        <div className="ml-5 mt-1 space-y-2 border-l-2 border-[var(--amanah-border)]/60 pl-3">
          {commentsEnabled && isReplying && (
            <div className="mb-2 flex items-start gap-2 pt-1">
              <AmanahAvatar
                name={
                  currentUser?.name || currentUser?.username || session?.user?.name || session?.user?.username || 'You'
                }
                src={currentUser?.profilePhoto}
                alt=""
                size="small"
                className="h-6 w-6 overflow-hidden bg-[var(--amanah-surface-raised)]"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <TextAreaWithMentionsAndHashTags
                  content={replyContent}
                  setContent={setReplyContent}
                  placeholder={t('replyToName', { name: replyToName })}
                  shouldFocusOnMount
                  onSubmit={handleCreateReply}
                />
                <div className="flex justify-end gap-1.5">
                  <AmanahButton variant="ghost" size="small" onClick={handleCancelReply} className="h-7 min-h-7 px-2 text-xs">
                    {tCommon('cancel')}
                  </AmanahButton>
                  <AmanahButton
                    type="button"
                    onClick={handleCreateReply}
                    variant="primary"
                    size="small"
                    disabled={replyContent.trim() === ''}
                    loading={createReplyMutation.isPending}
                    aria-label={t('postReply')}
                    title={t('postReply')}
                    className="h-7 min-h-7 px-2.5 text-xs"
                    leadingIcon={<Send className="h-3 w-3" aria-hidden />}>
                    {t('reply')}
                  </AmanahButton>
                </div>
              </div>
            </div>
          )}
          {repliesShown && <CommentReplies parentId={commentId} />}
          {numberOfReplies !== 0 && (
            <button
              type="button"
              onClick={toggleReplies}
              className="my-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--amanah-primary)] transition-colors hover:underline">
              <span className="inline-block h-px w-3 bg-[var(--amanah-primary)]/40" />
              {!repliesShown ? t('showReplies', { count: numberOfReplies }) : t('hideReplies')}
            </button>
          )}
        </div>
      </div>
    );
  },
  (oldProps, newProps) =>
    oldProps.id === newProps.id &&
    oldProps.isLiked === newProps.isLiked &&
    oldProps.content === newProps.content &&
    oldProps.repliesShown === newProps.repliesShown &&
    oldProps.isOwnComment === newProps.isOwnComment &&
    oldProps._count.commentLikes === newProps._count.commentLikes &&
    oldProps._count.replies === newProps._count.replies &&
    oldProps.queryKey === newProps.queryKey &&
    oldProps.setRepliesVisibility === newProps.setRepliesVisibility,
);

Comment.displayName = 'Comment';
