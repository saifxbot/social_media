'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { useOverlayTriggerState } from 'react-stately';
import { Heart, X } from 'lucide-react';
import { Modal } from '@/components/shared/modals';
import { ProfilePhoto } from '@/components/shared/ui/profile';
import type { PostLiker } from '@/lib/postLikers';
import { AmanahEmptyState, AmanahSpinner } from '@/components/shared/amanah';
import InfiniteScrollTrigger from '@/components/shared/misc/InfiniteScrollTrigger';
import { useTranslations } from 'next-intl';

export function usePostLikersModal() {
  const state = useOverlayTriggerState({});
  return { open: state.open, close: state.close, isOpen: state.isOpen, state };
}

export function PostLikersModal({
  postId,
  state,
}: {
  postId: number;
  state: ReturnType<typeof useOverlayTriggerState>;
}) {
  const t = useTranslations('posts');
  const tCommon = useTranslations('common');
  const [likers, setLikers] = useState<PostLiker[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const ref = useRef(null);

  const fetchLikers = useCallback(
    async (pageNum: number, append: boolean) => {
      if (pageNum === 1) setLoading(true);
      else setLoadingMore(true);
      try {
        const res = await fetch(`/api/posts/${postId}/likes?page=${pageNum}&limit=20`);
        if (!res.ok) return;
        const data = await res.json();
        setTotal(data.total ?? 0);
        setLikers((prev) => (append ? [...prev, ...data.likers] : data.likers));
        setPage(pageNum);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [postId],
  );

  useEffect(() => {
    if (!state.isOpen) return;
    fetchLikers(1, false);
  }, [state.isOpen, fetchLikers]);

  const hasMore = likers.length < total;
  const loadNextPage = useCallback(() => fetchLikers(page + 1, true), [fetchLikers, page]);

  return (
    <AnimatePresence>
      {state.isOpen && (
        <Modal state={state}>
          <div className="flex h-full w-full items-end justify-center md:items-center" ref={ref}>
            <motion.div
              initial={{ y: '10%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '10%', opacity: 0 }}
              className="flex max-h-[80vh] w-full flex-col rounded-t-3xl border border-border bg-card md:w-[420px] md:rounded-3xl">
              <div className="flex items-center justify-between border-b border-border/50 px-5 py-4">
                <h2 className="flex items-center gap-1.5 text-base font-bold text-foreground">
                  <Heart className="h-4 w-4 fill-primary text-primary" />
                  {t('reactions')}
                </h2>
                <button
                  type="button"
                  onClick={state.close}
                  aria-label={tCommon('close')}
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-muted/40">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center py-16">
                    <AmanahSpinner size="large" />
                  </div>
                ) : likers.length === 0 ? (
                  <AmanahEmptyState title={t('noReactionsYet')} className="py-16" />
                ) : (
                  <ul className="divide-y divide-border/40">
                    {likers.map((liker) => (
                      <li key={liker.userId} className="flex items-center gap-3 px-5 py-3">
                        <div className="h-10 w-10 shrink-0">
                          <ProfilePhoto name={liker.name} username={liker.username} photoUrl={liker.profilePhoto} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/${liker.username}`}
                            onClick={state.close}
                            className="block truncate text-sm font-semibold text-foreground hover:underline">
                            {liker.name}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground">@{liker.username}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <InfiniteScrollTrigger
                hasMore={hasMore}
                isLoading={loadingMore}
                onLoadMore={loadNextPage}
                rootMargin="100px"
              />
            </motion.div>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}
