/**
 * PATCH /api/posts/:postId
 * - Allows an authenticated user to edit a post.
 */
import { NextResponse } from 'next/server';
import { serverWritePost } from '@/hooks/serverWritePost';

export async function PATCH(request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  const postId = parseInt(params.postId, 10);
  if (Number.isNaN(postId)) {
    return NextResponse.json({ error: 'Invalid post id' }, { status: 400 });
  }

  const formData = await request.formData();
  return serverWritePost({
    formData,
    type: 'edit',
    postId,
  });
}
