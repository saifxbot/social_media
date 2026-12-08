'use client';

import { useCallback } from 'react';
import { format } from 'date-fns';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { AmanahMediaViewer } from '@/components/shared/amanah';
import { Comments } from '@/components/comments';
import { usePostLikesMutations } from '@/features/posts';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';
import type { GetPost } from '@/types/definitions';

export interface DiscoverMediaViewerProps {
  post: GetPost | null;
  onClose: () => void;
}

export function DiscoverMediaViewer({ post, onClose }: DiscoverMediaViewerProps) {
  const t = useTranslations('discover');
  const dateLocale = getDateFnsLocale(useLocale());
  const postId = post?.id ?? 0;
  const { data } = useQuery<GetPost>({
    queryKey: ['posts', postId],
    queryFn: async () => {
      const response = await fetch(`/api/posts/${postId}`);
      if (!response.ok) throw new Error(t('unableToLoadMedia'));
      return response.json() as Promise<GetPost>;
    },
    initialData: post ?? undefined,
    enabled: Boolean(post),
    staleTime: 60_000,
  });
  const { likeMutation, unLikeMutation } = usePostLikesMutations({ postId, trackAnalytics: true });
  const handleLike = useCallback(() => {
    if (!data) return;
    if (data.isLiked) unLikeMutation.mutate();
    else likeMutation.mutate();
  }, [data, likeMutation, unLikeMutation]);

  const media = data?.visualMedia[0];
  if (!post || !data || !media) return null;

  const title = data.content || data.description || t('postFallback', { id: data.id });

  return (
    <AmanahMediaViewer
      open
      onClose={onClose}
      title={title}
      date={format(new Date(data.createdAt), 'MMM d, yyyy', { locale: dateLocale })}
      src={media.url}
      alt={title}
      isVideo={media.type === 'VIDEO'}
      contentId={media.videoId ?? `post:${data.id}:media:0`}
      videoId={media.videoId}
      creatorId={data.user.id}
      videoPolicy={media}
      poster={media.thumbnail}
      liked={data.isLiked}
      like={{
        count: data._count.postLikes,
        onClick: handleLike,
        label: data.isLiked ? t('unlikePost') : t('likePost'),
      }}
      comment={{ count: data._count.comments, label: t('comments') }}>
      {data.allowComment && <Comments postId={data.id} creatorId={data.user.id} />}
    </AmanahMediaViewer>
  );
}
