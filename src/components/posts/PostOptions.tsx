'use client';

import { PostVisibility } from '@prisma/client';
import { Item, Section } from 'react-stately';
import { useDialogs } from '@/hooks/useDialogs';
import { GetVisualMedia } from '@/types/definitions';
import { Key, useCallback, useState } from 'react';
import { useSession } from 'next-auth/react';
import { ReportDialog } from '@/components/shared/report/ReportDialog';
import { useCreatePostModal } from '@/hooks/useCreatePostModal';
import { useDeletePostMutation } from '@/features/posts';
import { DropdownMenuButton } from '@/components/shared/ui/dropdown';
import { useTranslations } from 'next-intl';

export function PostOptions({
  postId,
  content,
  visualMedia,
  description,
  visibility,
  category,
  allowComment,
  allowShare,
  allowRepost,
  isOwnPost = false,
  isPlainRepost = false,
  onPostDeleted,
  onPostEdited,
  onNotInterested,
  onReportSubmitted,
}: {
  postId: number;
  content: string | null;
  visualMedia?: GetVisualMedia[];
  description?: string | null;
  visibility?: PostVisibility;
  category?: string | null;
  allowComment?: boolean;
  allowShare?: boolean;
  allowRepost?: boolean;
  isOwnPost?: boolean;
  /** A plain repost has no content of its own, so it can only be deleted, not edited. */
  isPlainRepost?: boolean;
  onPostDeleted?: () => void;
  onPostEdited?: () => void;
  onNotInterested?: () => void;
  onReportSubmitted?: () => void;
}) {
  const t = useTranslations('posts');
  const tReports = useTranslations('reports');
  const tVideos = useTranslations('videos');
  const tCommon = useTranslations('common');
  const { data: session } = useSession();
  const [reportOpen, setReportOpen] = useState(false);
  const { confirm } = useDialogs();
  const { launchEditPost } = useCreatePostModal();
  const { deleteMutation } = useDeletePostMutation();

  const handleDeleteClick = useCallback(() => {
    confirm({
      title: t('deletePostTitle'),
      message: t('deletePostMessage'),
      onConfirm: () => {
        setTimeout(
          () =>
            deleteMutation.mutate(
              { postId },
              {
                onSuccess: () => onPostDeleted?.(),
              },
            ),
          300,
        );
      },
    });
  }, [confirm, deleteMutation, onPostDeleted, postId, t]);

  const handleEditClick = useCallback(() => {
    launchEditPost({
      postId,
      initialContent: content ?? '',
      initialVisualMedia: visualMedia ?? [],
      initialDescription: description ?? '',
      initialVisibility: visibility,
      initialCategory: category ?? '',
      initialAllowComment: allowComment,
      initialAllowShare: allowShare,
      initialAllowRepost: allowRepost,
      onSuccess: onPostEdited,
    });
  }, [
    launchEditPost,
    postId,
    content,
    visualMedia,
    description,
    visibility,
    category,
    allowComment,
    allowShare,
    allowRepost,
    onPostEdited,
  ]);

  const handleOptionClick = useCallback(
    (key: Key) => {
      if (key === 'edit') {
        handleEditClick();
      } else if (key === 'delete') {
        handleDeleteClick();
      } else if (key === 'report') {
        setReportOpen(true);
      } else if (key === 'not_interested') {
        onNotInterested?.();
      }
    },
    [handleEditClick, handleDeleteClick, onNotInterested],
  );

  const canReport = !isOwnPost && !!session?.user;

  // Logged-out viewers and owners with no applicable action get no menu at all.
  if (!isOwnPost && !canReport) return null;

  return (
    <>
      <DropdownMenuButton key={`posts-${postId}-options`} label={t('postOptions')} onAction={handleOptionClick}>
        <Section>
          {isOwnPost && !isPlainRepost ? <Item key="edit">{t('editPost')}</Item> : null}
          {isOwnPost ? <Item key="delete">{t('deletePost')}</Item> : null}
          {canReport && onNotInterested ? <Item key="not_interested">{tVideos('notInterested')}</Item> : null}
          {canReport ? <Item key="report">{tCommon('report')}</Item> : null}
        </Section>
      </DropdownMenuButton>
      {reportOpen && (
        <ReportDialog
          targetType="POST"
          targetId={postId}
          title={tReports('reportPost')}
          open={reportOpen}
          onOpenChange={setReportOpen}
          onSubmitted={onReportSubmitted}
        />
      )}
    </>
  );
}
