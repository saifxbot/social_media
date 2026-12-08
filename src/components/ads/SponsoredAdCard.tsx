'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Heart, MessageCircle, Send, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { trackEvent } from '@/lib/event-tracker';
import { AD_FORMAT, CONTENT_SOURCE, EVENTS } from '@/lib/analytics-events';
import { cn } from '@/lib/cn';
import { ProfilePhoto, ProfilePhotoOwn } from '@/components/shared/ui/profile';
import type { FeedServedAd } from '@/features/ads/hooks/useFeedAds';

type AdCommentDto = {
  id: number;
  adId: string;
  content: string;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    username: string | null;
    profilePhoto: string | null;
  };
};

type Props = {
  ad: FeedServedAd;
  userId: string;
  className?: string;
  isHiddenElsewhere?: boolean;
  onHidden?: (adId: string) => void;
  onUnhidden?: (adId: string) => void;
};

export function SponsoredAdCard({
  ad,
  userId,
  className,
  isHiddenElsewhere = false,
  onHidden,
  onUnhidden,
}: Props) {
  const tFeed = useTranslations('feed');
  const rootRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const [impressionId, setImpressionId] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const [liking, setLiking] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const [commentCount, setCommentCount] = useState(ad.commentCount ?? 0);
  const [hidden, setHidden] = useState(false);
  const [hiding, setHiding] = useState(false);
  const recordedRef = useRef(false);

  const commentsQueryKey = useMemo(() => ['ads', ad.adId, 'comments'] as const, [ad.adId]);

  const { data: comments = [], isPending: commentsLoading } = useQuery({
    queryKey: commentsQueryKey,
    queryFn: async () => {
      const res = await fetch(`/api/ads/${ad.adId}/comments`);
      if (!res.ok) return [] as AdCommentDto[];
      const json = (await res.json()) as { comments?: AdCommentDto[] };
      return json.comments ?? [];
    },
    enabled: commentsOpen,
  });

  useEffect(() => {
    const el = rootRef.current;
    if (!el || recordedRef.current || hidden) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry?.isIntersecting || recordedRef.current) return;
        recordedRef.current = true;
        observer.disconnect();

        void (async () => {
          try {
            const res = await fetch('/api/ads/impressions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                campaignId: ad.campaignId,
                creativeId: ad.creativeId,
                adId: ad.adId,
                placement: 'feed',
                pageUrl: typeof window !== 'undefined' ? window.location.pathname : '/feed',
                clickToken: ad.clickToken,
                clearingPrice: ad.clearingPrice,
              }),
            });
            if (res.ok) {
              const json = (await res.json()) as { id?: number };
              if (json.id) setImpressionId(json.id);
            }
          } catch {
            // non-blocking
          }

          trackEvent({
            event_name: EVENTS.AD_IMPRESSION,
            user_id: userId,
            ad_id: ad.adId,
            properties: {
              ad_format: AD_FORMAT.SPONSORED,
              is_skippable: true,
              ad_duration_sec: 0,
              watched_sec: 0,
              exposure_number: 1,
              content_source: CONTENT_SOURCE.HOMEPAGE_FEED,
              campaign_id: ad.campaignId,
              creative_id: ad.creativeId,
            },
          });
        })();
      },
      { threshold: 0.5 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [ad, userId, hidden]);

  const handleCta = async () => {
    try {
      await fetch('/api/ads/clicks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          impressionId: impressionId ?? undefined,
          campaignId: ad.campaignId,
          creativeId: ad.creativeId,
          adId: ad.adId,
          clickToken: ad.clickToken,
          clearingPrice: ad.clearingPrice,
        }),
      });
    } catch {
      // non-blocking
    }

    trackEvent({
      event_name: EVENTS.AD_CLICKED,
      user_id: userId,
      ad_id: ad.adId,
      properties: {
        ad_id: ad.adId,
        click_type: 'cta',
        campaign_id: ad.campaignId,
        creative_id: ad.creativeId,
      },
    });

    window.open(ad.ctaUrl, '_blank', 'noopener,noreferrer');
  };

  const handleLike = async () => {
    if (liked || liking) return;
    setLiking(true);
    setLiked(true);
    try {
      await fetch('/api/ads/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          impressionId: impressionId ?? undefined,
          campaignId: ad.campaignId,
          creativeId: ad.creativeId,
          adId: ad.adId,
        }),
      });
      trackEvent({
        event_name: EVENTS.AD_CLICKED,
        user_id: userId,
        ad_id: ad.adId,
        properties: {
          ad_id: ad.adId,
          click_type: 'like',
          campaign_id: ad.campaignId,
          creative_id: ad.creativeId,
        },
      });
    } catch {
      setLiked(false);
    } finally {
      setLiking(false);
    }
  };

  const handleHide = async () => {
    if (hiding) return;
    setHiding(true);
    setHidden(true);
    onHidden?.(ad.adId);
    try {
      await fetch('/api/ads/hide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adId: ad.adId }),
      });
      void queryClient.invalidateQueries({ queryKey: ['ads', 'serve'] });
    } catch {
      // keep hidden locally even if request fails
    } finally {
      setHiding(false);
    }
  };

  const handleUndoHide = async () => {
    onUnhidden?.(ad.adId);
    setHidden(false);
    try {
      await fetch('/api/ads/hide', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adId: ad.adId }),
      });
      void queryClient.invalidateQueries({ queryKey: ['ads', 'serve'] });
    } catch {
      setHidden(true);
      onHidden?.(ad.adId);
    }
  };

  const handlePostComment = async () => {
    const content = commentText.trim();
    if (!content || postingComment) return;
    setPostingComment(true);
    try {
      const res = await fetch(`/api/ads/${ad.adId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as { comment?: AdCommentDto };
      if (json.comment) {
        queryClient.setQueryData<AdCommentDto[]>(commentsQueryKey, (old) => [...(old ?? []), json.comment!]);
        setCommentCount((n) => n + 1);
        setCommentText('');
      }
    } finally {
      setPostingComment(false);
    }
  };

  const isVideo = ad.creativeType === 'VIDEO_AD';
  const displayName = ad.advertiserName || 'Advertiser';
  const username = ad.advertiserUsername || null;

  // Another feed slot already hid this ad — don't render a duplicate card.
  if (isHiddenElsewhere && !hidden) return null;

  if (hidden) {
    return (
      <div
        className={cn(
          'mb-4 flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card px-4 py-3 text-sm text-muted-foreground shadow-sm',
          className,
        )}>
        <p>Ad removed from your feed.</p>
        <button
          type="button"
          onClick={handleUndoHide}
          className="font-semibold text-primary hover:underline">
          Undo
        </button>
      </div>
    );
  }

  return (
    <article
      ref={rootRef}
      className={cn(
        'mb-4 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm',
        className,
      )}>
      <div className="flex items-start gap-3 px-4 pb-2 pt-3.5">
        <div className="h-11 w-11 flex-shrink-0">
          <ProfilePhoto
            name={displayName}
            username={username}
            photoUrl={ad.advertiserProfilePhoto}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold text-foreground">
            {username ? (
              <Link href={`/${username}`} className="hover:underline">
                {displayName}
              </Link>
            ) : (
              displayName
            )}
          </h2>
          <p className="text-xs font-medium text-muted-foreground">{tFeed('sponsored')}</p>
        </div>
        <button
          type="button"
          onClick={handleHide}
          disabled={hiding}
          aria-label="Hide ad"
          title="Hide ad"
          className="rounded-full p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 pb-4">
        {ad.mediaUrl && (
          <div className="mb-3 overflow-hidden rounded-xl bg-muted">
            {isVideo ? (
              <video
                src={ad.mediaUrl}
                className="aspect-video w-full object-cover"
                controls
                muted
                playsInline
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={ad.mediaUrl} alt="" className="aspect-[1.91/1] w-full object-cover" />
            )}
          </div>
        )}

        <h3 className="text-base font-semibold text-foreground">{ad.headline}</h3>
        {ad.description && (
          <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{ad.description}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCta}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90">
            {ad.ctaText || 'Learn more'}
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-1 border-t border-border/40 pt-2">
          <button
            type="button"
            onClick={handleLike}
            disabled={liked || liking}
            aria-pressed={liked}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition hover:bg-accent/50',
              liked ? 'text-rose-500' : 'text-muted-foreground hover:text-foreground',
            )}>
            <Heart className={cn('h-4 w-4', liked && 'fill-current')} />
            {liked ? 'Liked' : 'Like'}
          </button>
          <button
            type="button"
            onClick={() => setCommentsOpen((open) => !open)}
            aria-pressed={commentsOpen}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium transition hover:bg-accent/50',
              commentsOpen ? 'text-sky-500' : 'text-muted-foreground hover:text-foreground',
            )}>
            <MessageCircle className="h-4 w-4" />
            Comment{commentCount > 0 ? ` · ${commentCount}` : ''}
          </button>
        </div>

        <AnimatePresence>
          {commentsOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden">
              <div className="mt-2 space-y-3 border-t border-border/40 pt-3">
                {commentsLoading ? (
                  <p className="text-sm text-muted-foreground">Loading comments…</p>
                ) : comments.length === 0 ? (
                  <p className="py-2 text-center text-sm italic text-muted-foreground/70">
                    Be the first to comment on this ad
                  </p>
                ) : (
                  comments.map((comment) => (
                    <div key={comment.id} className="flex gap-2.5">
                      <div className="h-8 w-8 flex-shrink-0">
                        <ProfilePhoto
                          name={comment.user.name || comment.user.username || 'User'}
                          username={comment.user.username}
                          photoUrl={comment.user.profilePhoto}
                        />
                      </div>
                      <div className="min-w-0 flex-1 rounded-2xl bg-muted/60 px-3 py-2">
                        <p className="text-sm font-semibold text-foreground">
                          {comment.user.name || comment.user.username || 'User'}
                        </p>
                        <p className="whitespace-pre-wrap text-sm text-foreground/90">{comment.content}</p>
                      </div>
                    </div>
                  ))
                )}

                <div className="flex items-center gap-2 pt-1">
                  <div className="h-8 w-8 flex-shrink-0">
                    <ProfilePhotoOwn />
                  </div>
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handlePostComment();
                      }
                    }}
                    placeholder="Write a comment…"
                    className="min-w-0 flex-1 rounded-full border border-border/60 bg-background px-3 py-2 text-sm outline-none ring-primary/30 focus:ring-2"
                    maxLength={2000}
                  />
                  <button
                    type="button"
                    onClick={() => void handlePostComment()}
                    disabled={!commentText.trim() || postingComment}
                    aria-label="Post comment"
                    className="rounded-full p-2 text-primary transition hover:bg-primary/10 disabled:opacity-40">
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </article>
  );
}
