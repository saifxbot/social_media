import { PostVisibility } from '@prisma/client';
import { useCreatePostModalContextApi } from '@/contexts/CreatePostModalContext';
import { GetPostBase, GetVisualMedia } from '@/types/definitions';

export function useCreatePostModal() {
  const { setShown, setToEditValues, setHideMediaUpload } = useCreatePostModalContextApi();

  const launchCreatePost = ({
    initialContent,
    hideMediaUpload,
    defaultPostType,
    autoOpenUpload,
  }: {
    initialContent?: string;
    hideMediaUpload?: boolean;
    defaultPostType?: string;
    autoOpenUpload?: boolean;
  } = {}) => {
    if (initialContent) {
      setToEditValues({
        postId: 0, // 0 indicates new post, not edit
        initialContent,
        initialVisualMedia: [],
        initialPostType: defaultPostType,
        autoOpenUpload,
      });
    } else {
      setToEditValues(
        defaultPostType || autoOpenUpload
          ? {
              postId: 0,
              initialContent: '',
              initialVisualMedia: [],
              initialPostType: defaultPostType,
              autoOpenUpload,
            }
          : null,
      );
    }
    setHideMediaUpload(hideMediaUpload ?? false);
    setShown(true);
  };

  const launchEditPost = ({
    initialContent,
    initialVisualMedia,
    postId,
    initialDescription,
    initialVisibility,
    initialCategory,
    initialAllowComment,
    initialAllowShare,
    initialAllowRepost,
    initialPostType,
    onSuccess,
  }: {
    initialContent: string;
    initialVisualMedia: GetVisualMedia[];
    postId: number;
    initialDescription?: string;
    initialVisibility?: PostVisibility;
    initialCategory?: string;
    initialAllowComment?: boolean;
    initialAllowShare?: boolean;
    initialAllowRepost?: boolean;
    initialPostType?: string;
    onSuccess?: () => void;
  }) => {
    setToEditValues({
      postId,
      initialContent,
      initialVisualMedia,
      initialDescription,
      initialVisibility,
      initialCategory,
      initialAllowComment,
      initialAllowShare,
      initialAllowRepost,
      initialPostType,
      onSuccess,
    });
    setShown(true);
  };

  /** Open the composer to quote `quoteOf` (text only; the server resolves the final target). */
  const launchQuotePost = ({ quoteOf, textRequired = false }: { quoteOf: GetPostBase; textRequired?: boolean }) => {
    setToEditValues({
      postId: 0,
      initialContent: '',
      initialVisualMedia: [],
      quoteOf,
      quoteTextRequired: textRequired,
    });
    setHideMediaUpload(true);
    setShown(true);
  };

  const exitCreatePostModal = () => {
    setShown(false);
  };

  return { launchCreatePost, launchEditPost, launchQuotePost, exitCreatePostModal };
}
