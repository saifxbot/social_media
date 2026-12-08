/**
 * DELETE /api/posts/:postId
 * - Allows an authenticated user to delete a post.
 */

import { NextResponse } from 'next/server';
import { deletePostWithMedia } from '@/lib/posts/deletePost';
import { verifyAccessToPost } from './verifyAccessToPost';

export async function DELETE(request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  const postId = parseInt(params.postId, 10);
  if (!(await verifyAccessToPost(postId))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  // The post, its media and the videos made for them, then the files nothing else uses
  const id = await deletePostWithMedia(postId);
  if (id === null) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  return NextResponse.json({ id });
}
