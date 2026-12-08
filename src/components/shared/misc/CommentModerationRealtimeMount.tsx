'use client';

import { useCommentModerationRealtime } from '@/hooks/useCommentModerationRealtime';

/** Mount once under Providers so deferred AI hide reaches toast + comment caches. */
export function CommentModerationRealtimeMount() {
  useCommentModerationRealtime();
  return null;
}
