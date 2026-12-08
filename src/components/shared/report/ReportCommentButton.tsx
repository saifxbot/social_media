'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { ReportDialog } from './ReportDialog';

/**
 * Small text "Report" action for compact comment rows (Shorts player, discover modal).
 * Hidden for logged-out viewers and on the viewer's own comments.
 */
export function ReportCommentButton({
  commentId,
  authorId,
  className,
}: {
  commentId: number;
  authorId: string;
  className?: string;
}) {
  const tCommon = useTranslations('common');
  const tReports = useTranslations('reports');
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);

  if (!session?.user || session.user.id === authorId) return null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {tCommon('report')}
      </button>
      {open && (
        <ReportDialog
          targetType="COMMENT"
          targetId={commentId}
          title={tReports('reportComment')}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
