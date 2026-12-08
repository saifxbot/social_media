'use client';

import { useState } from 'react';
import { useDialogs } from '@/hooks/useDialogs';
import { AmanahButton } from '@/components/shared/amanah/amanah-buttons/AmanahButton';

export function CommentDialogsPreview() {
  const { prompt, confirm } = useDialogs();
  const [result, setResult] = useState('Preview only. No comments will be posted or deleted.');

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Comment dialogs preview</h1>
        <p className="mt-2 text-sm text-muted-foreground">Open an action to see the updated design.</p>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="font-semibold">Sample comment</p>
        <p className="mt-2 text-sm text-muted-foreground">Thanks for sharing this update!</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <AmanahButton
            size="small"
            onClick={() =>
              prompt({
                title: 'Reply',
                message: 'You are replying to a sample comment.',
                promptType: 'textarea',
                promptLabel: 'Write a reply...',
                onSubmit: (value) => setResult(`Preview reply: ${value}`),
              })
            }>
            Reply
          </AmanahButton>
          <AmanahButton
            size="small"
            variant="outline"
            onClick={() =>
              prompt({
                title: 'Edit Comment',
                promptType: 'textarea',
                promptLabel: 'Edit your comment',
                initialPromptValue: 'Thanks for sharing this update!',
                confirmLabel: 'Save changes',
                onSubmit: (value) => setResult(`Preview edit: ${value}`),
              })
            }>
            Edit
          </AmanahButton>
          <AmanahButton
            size="small"
            variant="danger"
            onClick={() =>
              confirm({
                title: 'Delete comment?',
                message: 'This comment will be permanently deleted. This cannot be undone.',
                confirmLabel: 'Delete',
                destructive: true,
                onConfirm: () => setResult('Preview deletion confirmed. No real comment was deleted.'),
              })
            }>
            Delete
          </AmanahButton>
        </div>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {result}
      </p>
      <AmanahButton
        variant="outline"
        size="small"
        className="self-start"
        onClick={() => document.documentElement.classList.toggle('dark')}>
        Toggle light / dark
      </AmanahButton>
    </main>
  );
}
