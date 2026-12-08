'use client';

import { Post } from '@/components/posts';
import { use, useCallback, useState } from 'react';

export default function Page(props: { params: Promise<{ postId: string }> }) {
  const params = use(props.params);
  const postId = parseInt(params.postId, 10);
  const [commentsShown, setCommentsShown] = useState(true);

  const toggleComments = useCallback(() => setCommentsShown((prev) => !prev), []);

  return (
    <div className="m-4">
      <Post id={postId} commentsShown={commentsShown} toggleComments={toggleComments} />
    </div>
  );
}
