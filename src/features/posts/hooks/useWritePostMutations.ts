import { InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { chunk } from 'lodash';
import { useSession } from 'next-auth/react';
import { GetVisualMedia, GetPost, PostIds } from '@/types/definitions';
import { POSTS_PER_PAGE } from '@/constants';
import { revokeVisualMediaObjectUrls } from '@/lib/revokeVisualMediaObjectUrls';
import { useToast } from '@/hooks/useToast';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { trackEvent } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';
import { PostFormValues } from '@/components/posts/createPostForm';

export function useWritePostMutations({
  visualMedia,
  exitCreatePostModal,
  processedVideos,
  onEditSuccess,
  quoteOfId,
}: {
  visualMedia: GetVisualMedia[];
  exitCreatePostModal: () => void;
  processedVideos?: Map<string, { cdnUrl: string; thumbnail: string }>;
  onEditSuccess?: () => void;
  /** Create a quote of this post instead of a regular post. */
  quoteOfId?: number;
}) {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const queryKey = ['users', session?.user?.id, 'posts'];
  const { showToast } = useToast();
  const { notifyError } = useErrorNotifier();

  const generateFormData = async (values: PostFormValues): Promise<FormData> => {
    const formData = new FormData();
    // `title` is the primary post content.
    if (values.title) formData.append('content', values.title);
    if (values.description) formData.append('description', values.description);
    formData.append('visibility', values.visibility);
    if (values.category) formData.append('category', values.category);
    formData.append('allowComment', String(values.allowComment));
    formData.append('allowShare', String(values.allowShare));
    formData.append('allowRepost', String(values.allowRepost));
    formData.append('postType', values.postType);
    if (quoteOfId) formData.append('quoteOfId', String(quoteOfId));
    formData.append('thumbnailIndex', String(values.thumbnailIndex));
    if (values.aiSignature) formData.append('aiSignature', values.aiSignature);
    if (values.aiTimestamp) formData.append('aiTimestamp', String(values.aiTimestamp));

    // Sequential so `files` and `filesBlurred` stay index-aligned.
    for (const { url, type, isBlurred } of visualMedia) {
      if (url.startsWith('blob:')) {
        if (type === 'VIDEO' && processedVideos?.has(url)) {
          const processed = processedVideos.get(url)!;
          formData.append('files', processed.cdnUrl);
          formData.append('videoThumbnails', processed.thumbnail);
        } else {
          const file = await fetch(url).then((r) => r.blob());
          formData.append('files', file, file.name);
        }
      } else {
        formData.append('files', url);
      }
      formData.append('filesBlurred', isBlurred ? 'true' : 'false');
    }

    return formData;
  };

  const createPostMutation = useMutation({
    mutationFn: async (values: PostFormValues) => {
      const res = await fetch(`/api/posts`, {
        method: 'POST',
        body: await generateFormData(values),
      });

      if (!res.ok) {
        let errorMessage = res.statusText;
        try {
          const errorData = await res.json();
          if (errorData?.error) errorMessage = errorData.error;
        } catch {
          // fallback to statusText
        }
        throw new Error(errorMessage);
      }
      // Return the created post to be used by callbacks.
      return (await res.json()) as GetPost;
    },
    onSuccess: (createdPost) => {
      // Track post creation
      trackEvent({
        event_name: EVENTS.FIRST_POST,
        content_id: String(createdPost.id),
        properties: {
          post_id: String(createdPost.id),
          has_media: visualMedia.length > 0,
          media_count: visualMedia.length,
        },
      });

      // Create a query for the created post
      qc.setQueryData(['posts', createdPost.id], createdPost);
      // The original's share count changed; cards that embed it (reposts of it) carry their own copy too
      if (quoteOfId) qc.invalidateQueries({ queryKey: ['posts'] });

      // Update the inifinite query of `PostIds`
      qc.setQueriesData<InfiniteData<PostIds>>({ queryKey }, (oldData) => {
        if (!oldData) return oldData;

        // Flatten the old pages first then prepend the newly created post
        const newPosts = [{ id: createdPost.id, commentsShown: false }, ...(oldData?.pages ?? []).flat()];

        // If the old data has no posts, just return the newly created post
        if (oldData.pages[0].length === 0) return { ...oldData, pages: [newPosts] };

        // Return the chunked new posts
        return {
          ...oldData,
          pages: chunk(newPosts, POSTS_PER_PAGE),
        };
      });

      exitCreatePostModal();
      revokeVisualMediaObjectUrls(visualMedia);
      showToast({
        title: 'Post Created',
        message: 'Your post was successfully created!',
        variant: 'success',
      });
    },
    onError: (error) => notifyError({ error, defaultMessage: 'Error Creating Post' }),
  });

  const updatePostMutation = useMutation({
    mutationFn: async ({ postId, values }: { postId: number; values: PostFormValues }) => {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'PATCH',
        body: await generateFormData(values),
      });

      if (!res.ok) {
        let errorMessage = res.statusText;
        try {
          const errorData = await res.json();
          if (errorData?.error) errorMessage = errorData.error;
        } catch {
          // fallback to statusText
        }
        throw new Error(errorMessage);
      }
      // Return the created post to be used by callbacks.
      return (await res.json()) as GetPost;
    },
    onSuccess: (updatedPost) => {
      // Update the query for the updated post
      qc.setQueryData(['posts', updatedPost.id], updatedPost);

      // Update the inifinite query of `PostIds` TODO: There might be no need for `setQueriesData`
      qc.setQueriesData<InfiniteData<PostIds>>({ queryKey }, (oldData) => {
        if (!oldData) return oldData;

        // Flatten the old pages first
        const oldPosts = oldData?.pages.flat();

        // Find the index of the updated post
        const index = oldPosts?.findIndex((post) => post.id === updatedPost.id);

        // Write the updated post
        oldPosts[index] = {
          id: updatedPost.id,
          commentsShown: false,
        };

        return {
          pages: chunk(oldPosts, POSTS_PER_PAGE),
          pageParams: oldData.pageParams,
        };
      });
      showToast({ title: 'Successfully Edited', type: 'success' });
      revokeVisualMediaObjectUrls(visualMedia);
      exitCreatePostModal();
      onEditSuccess?.();
    },
    onError: (err) => {
      notifyError(err, 'Error Creating Post');
    },
  });

  return { createPostMutation, updatePostMutation };
}
