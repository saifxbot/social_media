/** Shared client/server socket contract for deferred comment auto-hide. */

export type DeferredCommentKind = 'comment' | 'video_comment';

export const COMMENT_REMOVED_EVENT = 'moderation:comment_removed';

export type CommentRemovedPayload = {
  kind: DeferredCommentKind;
  commentId: number;
  videoId?: number;
  postId?: number;
};
