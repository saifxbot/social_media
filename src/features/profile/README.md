# Profile Feature

## Overview

Manages user profile functionality including profile viewing, editing, photo updates, and user data management.

## Structure

```
profile/
├── hooks/
│   ├── useSessionUserDataMutation.ts              # Update current user data
│   ├── useUpdateProfileAndCoverPhoto.ts           # Server-side photo upload (API routes)
│   ├── useUpdateProfileAndCoverPhotoClient.ts     # Client-side photo upload
│   └── useUserQuery.ts                            # Fetch user data
└── README.md
```

## Hooks

### `useUserQuery`

Fetches user profile data.

**Usage:**

```typescript
import { useUserQuery } from '@/features/profile';

const { data: user, isLoading } = useUserQuery({ userId });
```

**Returns:**

- User profile information
- Photos (profile, cover)
- Follower/following counts
- Relationship status

### `useSessionUserDataMutation`

Updates current logged-in user's profile data.

**Usage:**

```typescript
import { useSessionUserDataMutation } from '@/features/profile';

const { updateUserDataMutation, updateSessionUserPhotosMutation } = useSessionUserDataMutation();

updateUserDataMutation.mutate({
  name: 'New Name',
  bio: 'New bio',
  // ... other fields
});
```

**Features:**

- Profile information updates
- Photo URL updates
- Session synchronization
- Optimistic updates

### `useUpdateProfileAndCoverPhotoClient`

Client-side hook for uploading profile/cover photos.

**Usage:**

```typescript
import { useUpdateProfileAndCoverPhotoClient } from '@/features/profile';

const { inputFileRef, handleFileUpload, isUploading } = useUpdateProfileAndCoverPhotoClient('profile'); // or 'cover'
```

**Features:**

- File validation (JPEG, PNG only)
- Size limits (5MB)
- Upload progress
- Error handling

### `useUpdateProfileAndCoverPhoto`

**Server-side only** - Used in API routes for photo processing.

**Usage:**

```typescript
// In API route
import { useUpdateProfileAndCoverPhoto } from '@/features/profile/hooks/useUpdateProfileAndCoverPhoto';

const fileUrl = await useUpdateProfileAndCoverPhoto(file, toUpdate, userId);
```

## Related Components

- `@/components/profile` - UI components (ProfileBlock, EditProfileForm, etc.)

## API Routes

- `GET /api/users/:userId` - Get user profile
- `PATCH /api/users/:userId` - Update profile
- `PATCH /api/users/:userId/profile-photo` - Update profile photo
- `PATCH /api/users/:userId/cover-photo` - Update cover photo

## State Management

- Query keys: `['users', userId]`
- Session data caching
- Optimistic UI updates
- Photo upload progress tracking

## Form Fields

Profile editing supports:

- `name` - Display name
- `bio` - Profile bio/about
- `username` - Unique username
- `dateOfBirth` - Birthday
- `gender` - Gender
- `relationshipStatus` - Relationship status
- `location` - Location
- `website` - Personal website
- `profilePhoto` - Profile picture
- `coverPhoto` - Cover image

## File Upload Specs

- **Allowed formats**: JPEG, JPG, PNG
- **Max size**: 5MB
- **Storage**: S3/Bunny CDN
- **Processing**: Server-side resize/optimization

## Dependencies

- `@tanstack/react-query` - Data fetching
- `next-auth` - Session management
- `@/hooks/useDialogs` - Confirmation dialogs
- `@/hooks/useToast` - Notifications
