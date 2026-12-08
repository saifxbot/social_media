import {
  CONTENT_SOURCE,
  CONTENT_TYPE,
  EVENTS,
  type ContentSource,
  type NegativeFeedbackProps,
} from '@/lib/analytics-events';

export function buildNegativeFeedbackEvent(input: {
  postId: number;
  viewerId?: string | null;
  exposureId?: string | null;
  contentSource: ContentSource;
  action: 'hide' | 'report';
}) {
  if (
    !Number.isSafeInteger(input.postId) ||
    input.postId <= 0 ||
    !input.viewerId?.trim() ||
    !input.exposureId?.trim() ||
    input.contentSource !== CONTENT_SOURCE.HOMEPAGE_FEED
  )
    return null;
  return {
    event_name: EVENTS.NEGATIVE_FEEDBACK,
    user_id: input.viewerId,
    content_id: String(input.postId),
    properties: {
      exposure_id: input.exposureId,
      action: input.action,
      object_type: CONTENT_TYPE.POST,
      content_source: CONTENT_SOURCE.HOMEPAGE_FEED,
      metric_version: 1,
    } satisfies NegativeFeedbackProps,
  };
}
