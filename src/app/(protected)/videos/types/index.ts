import { VideoCategory } from '@prisma/client';
import type { AgeGate } from '@/lib/moderation/videoPolicy';

export interface ApiVideo {
  id: number;
  title: string;
  description: string | null;
  thumbnail: string | null;
  duration: number | null;
  createdAt: string;
  url: string;
  category: VideoCategory;
  videoTitle?: string;
  uploader: {
    id: string;
    name: string | null;
    username: string | null;
    profilePhoto: string | null;
  };
  channel: {
    id: number;
    name: string;
    handle: string;
    avatar: string;
    subscriberCount: number;
    isSubscribedByMe: boolean;
  };
  stats: {
    views: number;
    comments: number;
  };
  videoLikes: number;
  likedByMe: boolean;
  isInWatchLater?: boolean;
  postId?: number | null;
  sources?: {
    label: string;
    src: string;
  }[];
  /** Admin-set playback policy; see src/lib/moderation/videoPolicy.ts. */
  isAgeRestricted?: boolean;
  isSensitive?: boolean;
  ageGate?: AgeGate;
}

export interface UpNextVideoProps {
  id: string;
  title: string;
  thumbnail: string;
  channelName: string;
  views: string;
  uploadedAt: string;
  duration?: string;
  onClick?: () => void;
}

export interface CommentData {
  id: string;
  content: string;
  replies?: CommentData[];
  createdAt: string;

  user: {
    id: string;
    name: string;
    image?: string;
  };

  _count: {
    likes: number;
  };
}

export interface CommentProps {
  comment: CommentData;
  isOwner?: boolean;
  onReply?: (commentId: string, replyText: string) => void;
  onDelete?: (commentId: string) => void;
  onLike?: (commentId: string, liked?: boolean) => void;
  level?: number;
}
