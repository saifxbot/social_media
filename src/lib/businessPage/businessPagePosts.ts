import type { PostVisibility, VisualMedia } from '@prisma/client';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

type PostWithCounts = {
  id: number;
  content: string | null;
  visibility: PostVisibility;
  createdAt: Date;
  visualMedia: Pick<VisualMedia, 'type' | 'fileName'>[];
  postLikes: { id: number }[];
  _count: { postLikes: number; comments: number };
};

export type BusinessPagePostResponse = {
  id: number;
  content: string | null;
  visibility: PostVisibility;
  createdAt: Date;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  visualMedia: ({ type: string; url: string } & Partial<VideoPolicy>)[];
};

export const selectBusinessPagePost = (userId: string | undefined) => ({
  id: true,
  content: true,
  visibility: true,
  createdAt: true,
  visualMedia: {
    select: { type: true, fileName: true },
  },
  postLikes: {
    select: { id: true },
    where: { userId },
  },
  _count: {
    select: {
      postLikes: true,
      comments: true,
    },
  },
});

/** File names of a page's post videos, for loadVideoPoliciesByFile. */
export function businessPagePostVideoFiles(posts: PostWithCounts[]): string[] {
  return posts.flatMap((post) => post.visualMedia.filter((m) => m.type === 'VIDEO').map((m) => m.fileName));
}

/**
 * `videoPolicies` (from loadVideoPoliciesByFile) attaches the admin-set age restriction /
 * sensitive flags to each video, and blanks the URL for a viewer it blocks.
 */
export function serializeBusinessPagePost(
  post: PostWithCounts,
  videoPolicies?: Map<string, VideoPolicy>,
): BusinessPagePostResponse {
  return {
    id: post.id,
    content: post.content,
    visibility: post.visibility,
    createdAt: post.createdAt,
    likesCount: post._count.postLikes,
    commentsCount: post._count.comments,
    isLiked: post.postLikes.length > 0,
    visualMedia: post.visualMedia.map(({ type, fileName }) => {
      const policy = type === 'VIDEO' ? videoPolicies?.get(fileName) : undefined;
      return {
        type,
        url: policy?.ageGate === 'BLOCKED' ? '' : (fileNameToUrl(fileName) as string),
        ...policy,
      };
    }),
  };
}
