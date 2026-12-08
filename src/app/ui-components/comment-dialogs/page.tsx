import { notFound } from 'next/navigation';
import { CommentDialogsPreview } from './preview';

export default function CommentDialogsPreviewPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <CommentDialogsPreview />;
}
