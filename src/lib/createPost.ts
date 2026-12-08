import { PostVisibility } from '@prisma/client';
import { GetPostBase, GetVisualMedia } from '@/types/definitions';

export interface ToEditValues {
  postId: number;
  initialContent: string;
  initialVisualMedia: GetVisualMedia[];
  initialDescription?: string;
  initialVisibility?: PostVisibility;
  initialCategory?: string;
  initialAllowComment?: boolean;
  initialAllowShare?: boolean;
  initialAllowRepost?: boolean;
  initialPostType?: string;
  autoOpenUpload?: boolean;
  /** When set, the composer creates a quote post embedding this post (text only). */
  quoteOf?: GetPostBase;
  /** Repost dialog: when false, empty text reposts the original without commentary. */
  quoteTextRequired?: boolean;
  onSuccess?: () => void;
}
