# Comments Feature

## Overview

Manages comment functionality including creation, replies, likes, and nested comment threads.

## Structure

```
comments/
├── hooks/
│   ├── useCommentLikesMutations.ts       # Like/unlike comments
│   ├── useCommentRepliesMutations.ts     # Reply to comments
│   └── useWriteCommentMutations.ts       # Create/delete comments
└── README.md
```

## Hooks

### `useCommentLikesMutations`

Handles comment like/unlike operations.

**Usage:**

```typescript
import { useCommentLikesMutations } from '@/features/comments';

const { likeMutation, unLikeMutation } = useCommentLikesMutations({
  commentId,
  postId,
});
likeMutation.mutate();
```

**Features:**

- Optimistic UI updates
- Like count management
- Query invalidation for post comments

### `useWriteCommentMutations`

Manages comment creation and deletion.

**Usage:**

```typescript
import { useWriteCommentMutations } from '@/features/comments';

const { createCommentMutation, deleteCommentMutation } = useWriteCommentMutations({
  postId,
});
createCommentMutation.mutate({ content });
```

**Features:**

- Real-time comment creation
- Automatic post comment count updates
- Analytics tracking

### `useCommentRepliesMutations`

Handles replies to comments (nested comments).

**Usage:**

```typescript
import { useCommentRepliesMutations } from '@/features/comments';

const { createReplyMutation } = useCommentRepliesMutations({
  commentId,
  postId,
});
createReplyMutation.mutate({ content });
```

## Related Components

- `@/components/comments` - UI components (Comment, Comments, CommentCreate, etc.)

## API Routes

- `POST /api/posts/:postId/comments` - Create comment
- `DELETE /api/comments/:commentId` - Delete comment
- `GET /api/posts/:postId/comments` - Get post comments
- `POST /api/comments/:commentId/replies` - Create reply

## State Management

- Query keys: `['posts', postId, 'comments']`
- Nested comment threads support
- Optimistic updates on creation/deletion
- Reply count tracking

## Features

- **Nested Comments**: Support for comment replies
- **Mentions**: Tag users in comments with @username
- **Hashtags**: Include hashtags in comments
- **Real-time Updates**: Optimistic UI updates

## Dependencies

- `@tanstack/react-query` - Data fetching
- `@/hooks/useAnalyticsTracking` - Analytics
- `@/hooks/useToast` - Notifications
