'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Heart, Lock, MessageCircle, Share2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { VisualMediaType } from '@prisma/client';
import { usePostLikesMutations } from '@/features/posts';
import { Comments } from '@/components/comments';
import { ShareModal } from '@/app/(protected)/videos/components/ShareModal';
import { PostOptions } from '@/components/posts/PostOptions';
import { PostLikersModal, usePostLikersModal } from '@/components/posts/PostLikersModal';
import { BusinessPagePostMediaCarousel } from '@/components/pages/BusinessPagePostMediaCarousel';
import type { BusinessPagePostVisibility } from '@/lib/businessPagePostVisibility';
import type { GetVisualMedia } from '@/types/definitions';
import { useEngagementTracking } from '@/hooks/useEngagementTracking';
import { CONTENT_SOURCE, CONTENT_TYPE } from '@/lib/analytics-events';
import { useUniqueReachTracking } from '@/hooks/useUniqueReachTracking';
import { AmanahAvatar, AmanahBadge, AmanahButton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';
import {
  resolveBusinessPagePostMediaType,
  useBusinessPagePostViewTracking,
  type BusinessPagePostTrackingContext,
} from '@/hooks/useBusinessPagePostViewTracking';

export type BusinessPagePostCardPost = {
  id: number;
  content: string | null;
  visualMedia: { type: string; url: string }[];
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  visibility: BusinessPagePostVisibility;
};

type BusinessPagePostCardProps = {
  post: BusinessPagePostCardPost;
  pageName: string;
  pageLogo: string | null;
  isOwner: boolean;
  tracking?: BusinessPagePostTrackingContext;
  onPostDeleted?: (postId: number) => void;
  onPostEdited?: () => void;
};

export function BusinessPagePostCard({
  post,
  pageName,
  pageLogo,
  isOwner,
  tracking,
  onPostDeleted,
  onPostEdited,
}: BusinessPagePostCardProps) {
  const tCommon = useTranslations('common');
  const cardRef = useRef<HTMLElement>(null);
  const [isLiked, setIsLiked] = useState(post.isLiked);
  const [likesCount, setLikesCount] = useState(post.likesCount);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount);
  const [commentsShown, setCommentsShown] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const likersModal = usePostLikersModal();

  const postAnalytics = useMemo(
    () =>
      tracking
        ? {
            pageId: tracking.pageId,
            creatorId: tracking.ownerId,
            contentSource: CONTENT_SOURCE.BUSINESS_PAGE,
            userId: tracking.userId,
          }
        : undefined,
    [tracking],
  );

  const { likeMutation, unLikeMutation } = usePostLikesMutations({
    postId: post.id,
    analytics: postAnalytics,
  });
  const engagement = useEngagementTracking({ userId: tracking?.userId });

  const mediaType = useMemo(() => resolveBusinessPagePostMediaType(post.visualMedia), [post.visualMedia]);

  useUniqueReachTracking({
    elementRef: cardRef,
    contentId: post.id,
    contentType: CONTENT_TYPE.POST,
    viewerId: tracking?.userId,
    creatorId: tracking?.ownerId,
    contentSource: CONTENT_SOURCE.BUSINESS_PAGE,
    enabled: tracking?.pageStatus === 'APPROVED' && !isOwner,
  });

  useBusinessPagePostViewTracking(cardRef, {
    postId: post.id,
    pageId: tracking?.pageId ?? '',
    pageStatus: tracking?.pageStatus ?? 'PENDING',
    ownerId: tracking?.ownerId ?? '',
    userId: tracking?.userId,
    isFollowing: tracking?.isFollowing,
    mediaType,
    enabled: Boolean(tracking) && !isOwner,
  });

  useEffect(() => {
    setIsLiked(post.isLiked);
    setLikesCount(post.likesCount);
    setCommentsCount(post.commentsCount);
  }, [post.isLiked, post.likesCount, post.commentsCount, post.id]);

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/posts/${post.id}` : `/posts/${post.id}`;

  const handleLikeToggle = useCallback(() => {
    if (isLiked) {
      setIsLiked(false);
      setLikesCount((c) => Math.max(0, c - 1));
      unLikeMutation.mutate(undefined, {
        onError: () => {
          setIsLiked(true);
          setLikesCount((c) => c + 1);
        },
      });
    } else {
      setIsLiked(true);
      setLikesCount((c) => c + 1);
      likeMutation.mutate(undefined, {
        onError: () => {
          setIsLiked(false);
          setLikesCount((c) => Math.max(0, c - 1));
        },
      });
    }
  }, [isLiked, likeMutation, unLikeMutation]);

  const handleCommentsToggle = useCallback(() => {
    setCommentsShown((prev) => !prev);
  }, []);

  const isLikePending = likeMutation.isPending || unLikeMutation.isPending;

  const visualMediaForEdit = useMemo(
    (): GetVisualMedia[] =>
      post.visualMedia.map((media) => ({
        type: media.type as VisualMediaType,
        url: media.url,
      })),
    [post.visualMedia],
  );

  const handlePostDeleted = useCallback(() => {
    onPostDeleted?.(post.id);
  }, [onPostDeleted, post.id]);

  return (
    <article ref={cardRef} className="overflow-hidden rounded-lg border border-border/50 bg-card/60">
      <div className="flex items-start gap-3 p-4 pb-3">
        <AmanahAvatar name={pageName} src={pageLogo} singleInitial />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{pageName}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {new Date(post.createdAt).toLocaleDateString('en-US', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
            {isOwner && (
              <AmanahBadge variant="neutral" className="inline-flex items-center gap-1">
                {post.visibility === 'PRIVATE' ? (
                  <>
                    <Lock className="h-3 w-3" />
                    {tCommon('private')}
                  </>
                ) : (
                  <>
                    <Globe className="h-3 w-3" />
                    {tCommon('public')}
                  </>
                )}
              </AmanahBadge>
            )}
          </div>
        </div>
        {isOwner && (
          <PostOptions
            postId={post.id}
            content={post.content}
            visualMedia={visualMediaForEdit}
            visibility={post.visibility}
            isOwnPost
            onPostDeleted={handlePostDeleted}
            onPostEdited={onPostEdited}
          />
        )}
      </div>

      {post.content && <p className="px-4 pb-3 text-sm leading-relaxed text-foreground">{post.content}</p>}

      {post.visualMedia.length > 0 && (
        <BusinessPagePostMediaCarousel
          media={post.visualMedia}
          postTitle={post.content || `${pageName} post`}
          postId={post.id}
          userId={tracking?.userId}
          creatorId={tracking?.ownerId}
        />
      )}

      <div className="flex items-center justify-between px-4 py-2.5 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          {likesCount > 0 && (
            <button type="button" onClick={likersModal.open} className="flex items-center gap-1.5 hover:underline">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white">
                <Heart className="h-2.5 w-2.5 fill-white" />
              </span>
              {likesCount}
            </button>
          )}
          {commentsCount > 0 && (
            <button
              type="button"
              onClick={handleCommentsToggle}
              className={`hover:underline ${likesCount > 0 ? 'ml-2' : ''}`}>
              {tCommon('commentsCount', { count: commentsCount })}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 border-t border-border/30">
        <AmanahButton
          variant="ghost"
          disabled={isLikePending}
          onClick={handleLikeToggle}
          leadingIcon={<Heart className={`h-4 w-4 ${isLiked ? 'fill-current' : ''}`} />}
          className={`!min-h-0 !rounded-none !py-3 ${isLiked ? '!text-primary' : '!text-muted-foreground'}`}>
          {tCommon('like')}
        </AmanahButton>
        <AmanahButton
          variant="ghost"
          onClick={handleCommentsToggle}
          leadingIcon={<MessageCircle className="h-4 w-4" />}
          className={`!min-h-0 !rounded-none !py-3 ${commentsShown ? '!text-primary' : '!text-muted-foreground'}`}>
          {tCommon('comment')}
        </AmanahButton>
        <AmanahButton
          variant="ghost"
          onClick={() => setIsShareOpen((prev) => !prev)}
          leadingIcon={<Share2 className="h-4 w-4" />}
          className="!min-h-0 !rounded-none !py-3 !text-muted-foreground">
          {tCommon('share')}
        </AmanahButton>
      </div>

      <AnimatePresence>
        {commentsShown && (
          <motion.div
            key={`${post.id}-comments`}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-border/30 px-4 py-3">
            <Comments
              postId={post.id}
              creatorId={tracking?.ownerId}
              contentSource={CONTENT_SOURCE.BUSINESS_PAGE}
              pageId={tracking?.pageId}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        videoUrl={shareUrl}
        videoTitle={post.content || `${pageName} post`}
        onShare={(method) => {
          if (!tracking) return;
          engagement.trackShare({
            objectId: String(post.id),
            objectType: CONTENT_TYPE.POST,
            creatorId: tracking.ownerId,
            contentSource: CONTENT_SOURCE.BUSINESS_PAGE,
            pageId: tracking.pageId,
            method,
          });
        }}
      />

      <PostLikersModal postId={post.id} state={likersModal.state} />
    </article>
  );
}
