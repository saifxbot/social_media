'use client';

import { useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { GetComment } from '@/types/definitions';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getComments } from '@/lib/client_data_fetching/getComments';
import { useSession } from 'next-auth/react';
import { useShouldAnimate } from '@/hooks/useShouldAnimate';
import { commentFramerVariants } from '@/lib/framerVariants';
import { AmanahSkeleton, AmanahTypography } from '@/components/shared/amanah';
import type { ContentSource } from '@/lib/analytics-events';
import { CommentCreate } from './CommentCreate';
import { Comment } from './Comment';

type CommentsProps = {
  postId: number;
  creatorId?: string | null;
  contentSource?: ContentSource;
  pageId?: string;
};

export function Comments({ postId, creatorId, contentSource, pageId }: CommentsProps) {
  const t = useTranslations('comments');
  const qc = useQueryClient();
  const queryKey = useMemo(() => ['posts', postId, 'comments'], [postId]);

  const { data: session } = useSession();
  const { shouldAnimate } = useShouldAnimate();

  const {
    data: comments,
    isPending,
    isError,
    error,
  } = useQuery<GetComment[], Error>({
    queryKey,
    queryFn: () => getComments({ postId }),
    // staleTime: 60000 * 10,
  });

  const setRepliesVisibility = useCallback(
    ({ commentId, shown }: { commentId: number; shown: boolean }) => {
      qc.setQueryData<GetComment[]>(queryKey, (oldComments) => {
        if (!oldComments) return oldComments;
        // Make a shallow copy of `oldComments`
        const newComments = [...oldComments];

        // Find the index of the comment to update
        const index = newComments.findIndex((comment) => comment.id === commentId);

        const oldComment = newComments[index];

        newComments[index] = {
          ...oldComment,
          repliesShown: shown,
        };

        return newComments;
      });
    },
    [qc, queryKey],
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col justify-between">
      <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 pb-2">
        {isPending ? (
          <div className="space-y-3 py-3" aria-label="Loading comments">
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex gap-2.5 px-1 py-1">
                <AmanahSkeleton className="h-7 w-7 shrink-0 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <AmanahSkeleton className="h-3 w-28 rounded" />
                  <AmanahSkeleton className="h-3 w-4/5 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : isError ? (
          <AmanahTypography role="alert" muted className="py-3 text-center text-sm">
            {error.message}
          </AmanahTypography>
        ) : (
          <AnimatePresence>
            {comments && comments.length > 0 ? (
              comments.map((comment) => (
                <motion.div
                  variants={commentFramerVariants}
                  initial={shouldAnimate ? 'start' : false}
                  animate="animate"
                  exit="exit"
                  key={`posts-${postId}-comments-${comment.id}`}>
                  <Comment
                    {...comment}
                    {...{
                      setRepliesVisibility,
                      queryKey,
                    }}
                    isOwnComment={session?.user?.id === comment.user.id}
                  />
                </motion.div>
              ))
            ) : (
              <AmanahTypography muted className="py-4 text-center text-xs italic">
                {t('beFirstToShareThoughts')}
              </AmanahTypography>
            )}
          </AnimatePresence>
        )}
      </div>
      <div className="shrink-0 border-t border-[var(--amanah-border)] bg-[var(--amanah-bg)] px-3 py-2">
        <CommentCreate postId={postId} creatorId={creatorId} contentSource={contentSource} pageId={pageId} />
      </div>
    </div>
  );
}
