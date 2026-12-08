# Posts Feature

## Overview

Handles all post-related functionality including creation, reading, updates, deletion, likes, and sorting.

## Structure

```
posts/
├── hooks/
│   ├── usePostLikesMutations.ts    # Like/unlike posts
│   ├── usePostsSorter.ts           # Server-side post sorting/filtering
│   └── useWritePostMutations.ts    # Create/update/delete posts
└── README.md
```

## Hooks

### `usePostLikesMutations`

Manages post like/unlike operations with optimistic updates.

**Usage:**

```typescript
import { usePostLikesMutations } from '@/features/posts';

const { likeMutation, unLikeMutation } = usePostLikesMutations({ postId });
likeMutation.mutate();
```

**Features:**

- Optimistic UI updates
- Automatic query invalidation
- Like count management

### `useWritePostMutations`

Handles post creation, updates, and deletion.

**Usage:**

```typescript
import { useWritePostMutations } from '@/features/posts';

const { createPostMutation, updatePostMutation, deletePostMutation } = useWritePostMutations();
createPostMutation.mutate({ content, visualMedia });
```

**Features:**

- Video upload support
- AI content suggestions
- NSFW detection
- Post scheduling

### `usePostsSorter`

Server-side utility for sorting and filtering posts (used in API routes).

**Usage:**

```typescript
import { usePostsSorter } from '@/features/posts/hooks/usePostsSorter';

const { limit, cursor, direction } = usePostsSorter(url);
```

## Related Components

- `@/components/posts` - UI components (Post, Posts, CreatePostDialog, etc.)

## API Routes

- `GET /api/posts/:id` - Get single post
- `POST /api/posts` - Create post
- `PATCH /api/posts/:id` - Update post
- `DELETE /api/posts/:id` - Delete post
- `GET /api/posts/hashtag/:hashtag` - Get posts by hashtag
- `GET /api/users/:userId/posts` - Get user's posts
- `GET /api/users/:userId/feed` - Get user's feed

## State Management

Uses React Query for:

- Query keys: `['posts', postId]`
- Optimistic updates on likes
- Infinite scroll pagination
- Stale-while-revalidate caching

## Dependencies

- `@tanstack/react-query` - Data fetching
- `@/hooks/useAnalyticsTracking` - Analytics
- `@/hooks/useToast` - Notifications
