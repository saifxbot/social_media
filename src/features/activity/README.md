# Activity Feature

## Overview

Manages user activity tracking, notifications, and read status updates.

## Structure

```
activity/
├── hooks/
│   ├── useActivitiesQuery.ts                       # Fetch user activities
│   ├── useNotificationsQuery.ts                    # Fetch notifications
│   └── useNotificationsReadStatusMutations.ts      # Mark notifications read
└── README.md
```

## Hooks

### `useActivitiesQuery`

Fetches user activity history with infinite scroll.

**Usage:**

```typescript
import { useActivitiesQuery } from '@/features/activity';

const { data, fetchNextPage, hasNextPage, isLoading, isFetchingNextPage } = useActivitiesQuery({ userId });
```

**Returns:**

- Activity feed items
- Activity types (likes, comments, follows, etc.)
- Timestamps
- Related users/posts

**Features:**

- Infinite scroll pagination
- Activity grouping
- Real-time updates

### `useNotificationsQuery`

Fetches user notifications.

**Usage:**

```typescript
import { useNotificationsQuery } from '@/features/activity';

const { data: notifications, unreadCount, isLoading } = useNotificationsQuery({ userId });
```

**Returns:**

- Notification items
- Unread count
- Notification types
- Related content

### `useNotificationsReadStatusMutations`

Marks notifications as read.

**Usage:**

```typescript
import { useNotificationsReadStatusMutations } from '@/features/activity';

const { markAsReadMutation, markAllAsReadMutation } = useNotificationsReadStatusMutations();

// Mark single notification as read
markAsReadMutation.mutate({ notificationId });

// Mark all as read
markAllAsReadMutation.mutate();
```

**Features:**

- Single notification marking
- Bulk mark all as read
- Optimistic updates
- Unread count updates

## Related Components

- `@/components/activity` - UI components (ActivityFeed, NotificationBell, etc.)

## API Routes

- `GET /api/users/:userId/activity` - Get user activities
- `GET /api/users/:userId/notifications` - Get notifications
- `PATCH /api/users/:userId/notifications/:id` - Mark notification read
- `PATCH /api/users/:userId/notifications` - Mark all read
- `GET /api/users/:userId/notifications/count` - Get unread count

## Activity Types

- `POST_LIKE` - Someone liked your post
- `POST_COMMENT` - Someone commented on your post
- `COMMENT_LIKE` - Someone liked your comment
- `COMMENT_REPLY` - Someone replied to your comment
- `FOLLOW` - Someone followed you
- `MENTION` - Someone mentioned you

## State Management

- Query keys: `['activities', userId]`, `['notifications', userId]`
- Infinite scroll with cursor pagination
- Real-time unread count
- Optimistic read status updates

## Pagination

- Uses cursor-based pagination
- Default: 20 items per page
- Auto-fetch on scroll

## Dependencies

- `@tanstack/react-query` - Data fetching
- `@/hooks/useAnalyticsTracking` - Analytics
- `@/hooks/useToast` - Notifications
