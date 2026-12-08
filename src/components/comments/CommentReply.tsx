'use client';

import { GetComment } from '@/types/definitions';
import { Key, memo, useCallback, useState } from 'react';
import { isEqual } from 'lodash';
import { useSearchParams } from 'next/navigation';
import { formatDistanceToNowStrict } from 'date-fns';
import { Item, Section } from 'react-stately';
import { AmanahCommentRow, AmanahEngagementBar } from '@/components/shared/amanah';
import { DropdownMenuButton } from '@/components/shared/ui/dropdown';
import { HighlightedMentionsAndHashTags } from '@/components/shared/misc';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { ReportDialog } from '@/components/shared/report/ReportDialog';

export const CommentReply = memo(
  ({
    id: commentId,
    content,
    createdAt,
    user: author,
    isOwnReply,
    isLiked,
    _count,
    handleEdit,
    handleDelete,
    likeComment,
    unLikeComment,
  }: GetComment & {
    isOwnReply: boolean;
    handleEdit: (params: { commentId: number; content: string }) => void;
    handleDelete: (params: { commentId: number }) => void;
    likeComment: (params: { commentId: number }) => void;
    unLikeComment: (params: { commentId: number }) => void;
  }) => {
    const numberOfLikes = _count.commentLikes;
    const { data: session } = useSession();
    const tCommon = useTranslations('common');
    const tReports = useTranslations('reports');
    const [reportOpen, setReportOpen] = useState(false);
    const handleLikeClick = useCallback(
      () => (!isLiked ? likeComment({ commentId }) : unLikeComment({ commentId })),
      [isLiked, likeComment, unLikeComment, commentId],
    );
    const onDropdownAction = useCallback(
      (key: Key) => {
        if (key === 'edit') {
          handleEdit({ commentId, content });
        } else {
          handleDelete({ commentId });
        }
      },
      [handleEdit, handleDelete, commentId, content],
    );

    const searchParams = useSearchParams();
    // Highlight comment if the `commentId` is equal to the `comment-id` search param
    const shouldHighlight = searchParams?.get('comment-id') === commentId.toString();

    return (
      <>
        <AmanahCommentRow
          authorName={author.name || author.username || 'Amanah user'}
          authorAvatar={author.profilePhoto}
          authorHref={author.username ? `/${author.username}` : undefined}
          subtitle={author.username ? `@${author.username}` : undefined}
          meta={`${formatDistanceToNowStrict(new Date(createdAt))} ago`}
          highlighted={shouldHighlight}
          actions={
            <div className="flex items-center gap-2">
              <AmanahEngagementBar
                like={{
                  count: numberOfLikes,
                  onClick: handleLikeClick,
                  label: isLiked ? 'Unlike reply' : 'Like reply',
                }}
                liked={isLiked}
              />
              {isOwnReply && (
                <DropdownMenuButton
                  key={`replies-${commentId}-options`}
                  label="Reply options"
                  onAction={onDropdownAction}>
                  <Section>
                    <Item key="edit">Edit reply</Item>
                    <Item key="delete">Delete reply</Item>
                  </Section>
                </DropdownMenuButton>
              )}
              {/* Replies are Comment rows too, so they report as COMMENT like top-level comments. */}
              {!isOwnReply && session?.user && (
                <DropdownMenuButton
                  key={`replies-${commentId}-report`}
                  label="Reply options"
                  onAction={() => setReportOpen(true)}>
                  <Section>
                    <Item key="report">{tCommon('report')}</Item>
                  </Section>
                </DropdownMenuButton>
              )}
            </div>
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
      </>
    );
  },
  (oldProps, newProps) => isEqual(oldProps, newProps),
);

CommentReply.displayName = 'CommentReply';
