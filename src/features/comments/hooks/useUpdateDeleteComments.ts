import { useDialogs } from '@/hooks/useDialogs';
import { QueryKey } from '@tanstack/react-query';
import { useUpdateDeleteCommentMutations } from './useUpdateDeleteCommentMutations';

// Use this hook for updating and deleting comments/replies.
export function useUpdateDeleteComments({ queryKey }: { queryKey: QueryKey }) {
  const { updateCommentMutation, deleteCommentMutation } = useUpdateDeleteCommentMutations({ queryKey });
  const { prompt, confirm } = useDialogs();

  const handleEdit = ({ commentId, content }: { commentId: number; content: string }) => {
    prompt({
      title: 'Edit Comment',
      confirmLabel: 'Save changes',
      promptLabel: 'Edit your comment',
      initialPromptValue: content,
      promptType: 'textarea',
      onSubmit: async (value) => {
        updateCommentMutation.mutate({ commentId, content: value });
      },
    });
  };

  const handleDelete = ({ commentId }: { commentId: number }) => {
    confirm({
      title: 'Delete comment?',
      message: 'This comment will be permanently deleted. This cannot be undone.',
      confirmLabel: 'Delete',
      destructive: true,
      onConfirm: () => {
        // Wait for the dialog to close before deleting the comment to pass the focus to
        // the next element first, preventing the focus from resetting to the top
        setTimeout(async () => {
          deleteCommentMutation.mutate({ commentId });
        }, 300);
      },
    });
  };

  return { handleEdit, handleDelete };
}
