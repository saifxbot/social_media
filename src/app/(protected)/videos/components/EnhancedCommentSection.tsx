'use client';

import { useState, useEffect, useMemo } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Comment } from './Comment';
import { useVideoCommentsQuery } from '../quries/useVideoCommentsQuery';
import { useCreateVideoCommentMutation } from '../mutations/useCreateVideoCommentMutation';
import { useDeleteVideoCommentMutation } from '../mutations/useDeleteVideoCommentMutation';
import { useLikeVideoCommentMutation } from '../mutations/useLikeVideoCommentMutation';
import { CommentData } from '../types';
import { ContentSource } from '@/lib/analytics-events';
import { useEngagementTracking } from '@/hooks/useEngagementTracking';
import { trackConfirmedAction } from '@/lib/event-tracker';
import { useTranslations } from 'next-intl';
import { useFeatureFlag } from '@/hooks/useFeatureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

interface EnhancedCommentSectionProps {
  videoId: number;
  videoCreatorId?: string | null;
  contentSource: ContentSource;
  isOwner?: boolean;
  onCommentsCountChange?: (count: number) => void;
}

function countAllComments(comments: CommentData[]): number {
  return comments.reduce((total, c) => total + 1 + countAllComments(c.replies ?? []), 0);
}

export function EnhancedCommentSection({
  videoId,
  isOwner = false,
  onCommentsCountChange,
  videoCreatorId,
  contentSource,
}: EnhancedCommentSectionProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const userId = session?.user.id;

  const [newComment, setNewComment] = useState('');
  const commentsEnabled = useFeatureFlag(FeatureFlagKey.COMMENTS_ENABLED);
  const tComments = useTranslations('comments');

  const { data: comments = [], isLoading } = useVideoCommentsQuery(videoId);
  const createComment = useCreateVideoCommentMutation(videoId);
  const deleteComment = useDeleteVideoCommentMutation(videoId);
  const likeComment = useLikeVideoCommentMutation(videoId);
  const engagement = useEngagementTracking({ userId });

  const totalCommentCount = useMemo(() => countAllComments(comments), [comments]);

  useEffect(() => {
    if (!isLoading) {
      onCommentsCountChange?.(totalCommentCount);
    }
  }, [totalCommentCount, isLoading, onCommentsCountChange]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!userId) {
      router.push('/login');
      return;
    }

    const text = newComment.trim();
    if (!text) return;

    createComment.mutate(
      { content: text, userId },
      {
        onSuccess: () => {
          engagement.trackCommentSubmit({
            objectId: String(videoId),
            objectType: 'video',
            creatorId: videoCreatorId ?? null,
            contentSource,
            charCount: text.length,
            hasReplyTo: false,
          });
        },
      },
    );

    setNewComment('');
  };

  const handleReply = (parentId: string, replyText: string) => {
    createComment.mutate(
      { content: replyText, parentId: Number(parentId), userId: userId! },
      {
        onSuccess: () => {
          engagement.trackCommentSubmit({
            objectId: String(videoId),
            objectType: 'video',
            creatorId: videoCreatorId ?? null,
            contentSource,
            charCount: replyText.length,
            hasReplyTo: true,
          });
        },
      },
    );
  };

  const handleDelete = (commentId: string) => {
    deleteComment.mutate(Number(commentId));
  };

  const handleLike = (commentId: string, liked: boolean | undefined, commentAuthorId?: string) => {
    likeComment.mutate(
      { commentId: Number(commentId), userId: userId!, liked: liked ?? false },
      {
        onSuccess: () => {
          if (!liked) trackConfirmedAction('like');
          engagement.trackLike({
            objectId: String(commentId),
            objectType: 'comment',
            creatorId: commentAuthorId ?? null,
            contentSource,
            likedByMe: liked ?? false,
          });
        },
      },
    );
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="border-b border-border p-4">
        <h2 className="text-foreground">{totalCommentCount} Comments</h2>
      </div>

      {/* Add comment form */}
      <div className="border-b border-border p-4">
        {commentsEnabled ? (
          <form onSubmit={handleSubmit} className="flex gap-3">
            <div className="flex-shrink-0">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-accent-foreground">
                CU
              </div>
            </div>
            <div className="flex-1 space-y-3">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onClick={() => !session && router.push('/login')}
                placeholder={session ? 'Add a comment...' : 'Sign in to comment'}
                className="w-full border-b border-border bg-transparent px-4 py-2 transition-colors focus:border-primary focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewComment('')}
                  className="rounded-full px-4 py-2 text-foreground transition-colors hover:bg-accent">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newComment.trim()}
                  className="rounded-full bg-primary px-4 py-2 text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50">
                  Comment
                </button>
              </div>
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">{tComments('commentsTurnedOff')}</p>
        )}
      </div>

      {/* Comments list */}
      <div className="max-h-[700px] overflow-y-auto">
        <div className="space-y-6 p-4">
          {comments.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No comments yet. Be the first to comment!</p>
          ) : (
            comments.map((comment: CommentData) => (
              <Comment
                key={comment.id}
                comment={comment}
                isOwner={isOwner}
                onReply={handleReply}
                onDelete={handleDelete}
                onLike={handleLike}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
