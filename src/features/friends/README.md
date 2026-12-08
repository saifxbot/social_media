# Friends Feature

## Overview

Manages the friend-request lifecycle (send / accept / decline / cancel) and the resulting mutual friendships between users.

## Structure

```
friends/
├── hooks/
│   └── useFriendsMutations.ts    # Send/accept/decline/cancel requests, unfriend
└── README.md
```

## Hooks

### `useFriendsMutations`

**Usage:**

```typescript
import { useFriendsMutations } from '@/features/friends';

const { sendRequestMutation, cancelRequestMutation, acceptRequestMutation, declineRequestMutation, unfriendMutation } =
  useFriendsMutations({ targetUserId });

sendRequestMutation.mutate();
acceptRequestMutation.mutate({ requestId });
declineRequestMutation.mutate({ requestId });
cancelRequestMutation.mutate({ requestId });
unfriendMutation.mutate();
```

`requestId` comes from `GetUser.pendingRequestId` (set whenever `friendStatus` is `PENDING_OUTGOING`/`PENDING_INCOMING`), or from the `requestId` returned by `GET /api/users/:userId/friend-requests`.

## API Routes

- `POST /api/users/:userId/friend-requests` — send a friend request (auto-accepts if the target already sent one)
- `PATCH /api/users/:userId/friend-requests/:requestId` — `{ action: 'accept' | 'decline' | 'cancel' }`
- `GET /api/users/:userId/friend-requests?direction=incoming|outgoing` — list pending requests
- `DELETE /api/users/:userId/following/:targetUserId` — unfriend (removes the mutual `Follow` pair)

## State Management

- Query key: `['users', targetUserId]`
- `GetUser.friendStatus`: `'NONE' | 'PENDING_OUTGOING' | 'PENDING_INCOMING' | 'FRIENDS'`
- Optimistic updates on all five mutations, reverted on error

## Business Rules

- A friendship is always mutual — created as two `Follow` rows the moment a request is accepted, removed together on unfriend.
- Only one pending request can exist per pair at a time; requesting the person who already requested you auto-accepts instead of creating a duplicate.
- Gender-interaction and block rules (`validateGenderInteraction`, `areUsersBlocked`) gate sending a request, same as the previous follow flow.
