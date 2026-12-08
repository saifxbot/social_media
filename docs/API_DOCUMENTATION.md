# Amanah API Documentation

## Overview

Amanah is a multimedia content platform with a comprehensive REST API. This documentation covers all available endpoints, including authentication, user management, content creation, analytics, and admin functions.

**Base URL**: `http://localhost:3000/api` (development) or your production domain

**API Version**: v1 (current)

---

## Table of Contents

1. [Authentication](#authentication)
2. [User Management](#user-management)
3. [Posts](#posts)
4. [Comments](#comments)
5. [Videos](#videos)
6. [Channels](#channels)
7. [Analytics](#analytics)
8. [Admin & Moderation](#admin--moderation)
9. [AI Features](#ai-features)
10. [Import & Integration](#import--integration)
11. [Other Features](#other-features)

---

## Authentication

### 1. Register

**Endpoint**: `POST /auth/register`

**Authentication**: None (Public)

**Request Body**:

```json
{
  "email": "user@example.com",
  "password": "password123",
  "firstName": "John",
  "lastName": "Doe",
  "dateOfBirth": "01/15/2000"
}
```

**Response**:

- **201 Created**: User successfully registered

```json
{
  "id": "user_id",
  "email": "user@example.com",
  "name": "John Doe",
  "createdAt": "2026-02-24T..."
}
```

- **400 Bad Request**: Validation error
- **409 Conflict**: Email already exists

**Validation**:

- Email: Required, valid format
- Password: Minimum 8 characters
- First Name, Last Name: Required
- Date of Birth: Required (format: MM/dd/yyyy), user must be 13+

---

### 2. Login

**Endpoint**: `POST /auth/login`

**Authentication**: None (Public)

**⭐ CURRENT METHOD** (Credentials-based - Email & Password)

**Request Body**:

```json
{
  "email": "user@example.com",
  "password": "password123"
}
```

**Response**:

- **200 OK**: Login successful

```json
{
  "user": {
    "id": "user_id",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe",
    "createdAt": "2026-02-24T..."
  },
  "session": {
    "token": "jwt_token_here",
    "expiresAt": "2026-02-25T..."
  }
}
```

- **401 Unauthorized**: Invalid email or password
- **400 Bad Request**: Missing required fields

**Validation**:

- Email: Required, valid format
- Password: Required, minimum 8 characters
- User must exist in system

**Features**:

- JWT-based session tokens
- Credentials-based authentication (email + password)
- Session expires after 24 hours
- Failed login attempts logged for security

### Login Flow

The current authentication system uses a credentials-based approach with the following flow:

**Step 1: User Registration**

```
POST /auth/register
→ Store user with hashed password (bcryptjs)
→ Return user ID
```

**Step 2: User Login**

```
POST /auth/login with email & password
→ Hash provided password and compare with stored hash
→ If match: Generate JWT session token
→ If no match: Return 401 Unauthorized
→ Return JWT token valid for 24 hours
```

**Step 3: API Requests with Session**

```
All authenticated requests require:
Authorization: Bearer <jwt_token>

Header will be automatically validated by NextAuth
If token invalid/expired: Return 401 Unauthorized
```

**Step 4: Password Management**

```
- Change Password: POST /auth/change-password (requires current password)
- Forgot Password: POST /auth/forgot-password (sends reset email)
- Reset Password: POST /auth/reset-password (uses email token)
```

**Session Configuration**:

- Token Type: JWT (JSON Web Token)
- Duration: 24 hours
- Refresh: Automatic on valid requests
- Storage: Secure, HttpOnly cookies (browser automatically sends)

**Example Login Process**:

```bash
# 1. User registers
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123",
    "firstName": "John",
    "lastName": "Doe",
    "dateOfBirth": "01/15/2000"
  }'

# 2. User logs in
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123"
  }'

# Response includes JWT token

# 3. Use token for authenticated requests
curl -X GET http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer <jwt_token>"
```

---

### 3. Forgot Password

**Endpoint**: `POST /auth/forgot-password`

**Authentication**: None (Public)

**Request Body**:

```json
{
  "email": "user@example.com"
}
```

**Response**:

- **200 OK**: Always returns 200 (email enumeration protection)

```json
{
  "message": "If an account exists with this email, a reset link has been sent"
}
```

**Features**:

- Sends password reset email via AWS SES
- Reset link expires in 24 hours
- Email enumeration protection (returns success even if email doesn't exist)

---

### 4. Reset Password

**Endpoint**: `POST /auth/reset-password`

**Authentication**: None (Public)

**Request Body**:

```json
{
  "token": "reset_token_from_email",
  "email": "user@example.com",
  "newPassword": "newpassword123"
}
```

**Response**:

- **200 OK**: Password successfully reset

```json
{
  "message": "Password reset successful"
}
```

- **400 Bad Request**: Invalid or expired token

**Validation**:

- Token must be valid and not expired (24 hours)
- New password minimum 8 characters
- User must be 13+ years old

---

### 5. Change Password

**Endpoint**: `POST /auth/change-password`

**Authentication**: Required (JWT session)

**Request Body**:

```json
{
  "currentPassword": "oldpassword123",
  "newPassword": "newpassword123"
}
```

**Response**:

- **200 OK**: Password changed successfully

```json
{
  "message": "Password changed successfully"
}
```

- **401 Unauthorized**: Invalid current password

---

### 6. Get Current User

**Endpoint**: `GET /auth/me`

**Authentication**: Required (JWT session)

**Response**:

- **200 OK**: Current authenticated user

```json
{
  "id": "user_id",
  "email": "user@example.com",
  "name": "John Doe",
  "image": "profile_image_url",
  "handle": "johndoe",
  "createdAt": "2026-02-24T..."
}
```

- **401 Unauthorized**: Not authenticated

---

### 7. NextAuth Routes (⚠️ LEGACY - OAuth-based)

**Endpoint**: `GET /auth/[...nextauth]`

**⚠️ DEPRECATED**: This OAuth-based authentication method has been replaced with credentials-based authentication (Email + Password).

**Previous Features**:

- OAuth provider callback handling (Google, etc.)
- Session management via OAuth tokens
- CSRF protection

**Migration Notes**:

- Old OAuth login is no longer the primary authentication method
- Users should now use the credentials-based login (Email + Password)
- Existing OAuth sessions may still be valid but new logins use credentials method

---

## User Management

### 7. Get All Users

**Endpoint**: `GET /users`

**Authentication**: Optional

**Query Parameters**:

- `search`: Search by name/email
- `page`: Page number (default: 1)
- `limit`: Results per page (default: 20)
- `sort`: Sort field (name, createdAt)

**Response**:

```json
{
  "users": [
    {
      "id": "user_id",
      "name": "John Doe",
      "email": "john@example.com",
      "handle": "johndoe",
      "bio": "User bio",
      "image": "profile_image_url"
    }
  ],
  "total": 100,
  "page": 1,
  "limit": 20
}
```

---

### 8. Get User Details

**Endpoint**: `GET /users/[userId]`

**Authentication**: Optional

**Response**:

```json
{
  "id": "user_id",
  "name": "John Doe",
  "email": "john@example.com",
  "handle": "johndoe",
  "bio": "User bio",
  "image": "profile_image_url",
  "verifiedAt": "2026-01-15T...",
  "followers": 150,
  "following": 50
}
```

---

### 9. Get Basic User Info

**Endpoint**: `GET /users-basic`

**Authentication**: Optional

**Query Parameters**:

- `ids`: Comma-separated user IDs

**Response**:

```json
[
  {
    "id": "user_id",
    "name": "John Doe",
    "image": "profile_image_url"
  }
]
```

**Use Case**: Quick lookups for user cards/lists

---

### 10. Get User Posts

**Endpoint**: `GET /users/[userId]/posts`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page

**Response**:

```json
{
  "posts": [...],
  "total": 25,
  "page": 1
}
```

---

### 11. Get User Photos

**Endpoint**: `GET /users/[userId]/photos`

**Authentication**: Optional

**Response**:

```json
{
  "photos": [
    {
      "id": "photo_id",
      "url": "photo_url",
      "createdAt": "2026-02-24T..."
    }
  ]
}
```

---

### 12. Get User Feed

**Endpoint**: `GET /users/[userId]/feed`

**Authentication**: Required

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page

**Response**:

```json
{
  "feed": [...],
  "total": 50,
  "page": 1
}
```

---

### 13. Upload Profile Photo

**Endpoint**: `POST /users/[userId]/profile-photo`

**Authentication**: Required (owned by user)

**Request**: Form data with image file

**Response**:

- **200 OK**: Photo uploaded

```json
{
  "id": "photo_id",
  "url": "new_profile_photo_url"
}
```

---

### 14. Upload Cover Photo

**Endpoint**: `POST /users/[userId]/cover-photo`

**Authentication**: Required (owned by user)

**Request**: Form data with image file

**Response**:

- **200 OK**: Cover photo uploaded

```json
{
  "url": "new_cover_photo_url"
}
```

---

### 15. Get User Activity

**Endpoint**: `GET /users/[userId]/activity`

**Authentication**: Optional

**Response**:

```json
{
  "activity": [
    {
      "type": "like|comment|follow",
      "targetId": "target_id",
      "createdAt": "2026-02-24T..."
    }
  ]
}
```

---

### 16. Get User Following

**Endpoint**: `GET /users/[userId]/following`

**Authentication**: Optional

**Response**:

```json
{
  "following": [
    {
      "id": "user_id",
      "name": "Jane Doe",
      "image": "profile_image_url"
    }
  ]
}
```

---

### 17. Follow User

**Endpoint**: `POST /users/[userId]/following/[targetUserId]`

**Authentication**: Required

**Response**:

- **201 Created**: Successfully followed

---

### 18. Unfollow User

**Endpoint**: `DELETE /users/[userId]/following/[targetUserId]`

**Authentication**: Required

**Response**:

- **200 OK**: Successfully unfollowed

---

### 19. Get User Notifications

**Endpoint**: `GET /users/[userId]/notifications`

**Authentication**: Required

**Response**:

```json
{
  "notifications": [
    {
      "id": "notification_id",
      "type": "like|comment|follow",
      "actor": {...},
      "read": false,
      "createdAt": "2026-02-24T..."
    }
  ]
}
```

---

### 20. Get Notification Count

**Endpoint**: `GET /users/[userId]/notifications/count`

**Authentication**: Required

**Response**:

```json
{
  "unread": 5,
  "total": 42
}
```

---

### 21. Mark Notification as Read

**Endpoint**: `PATCH /users/[userId]/notifications/[notificationId]`

**Authentication**: Required

**Response**:

- **200 OK**: Notification marked as read

---

### 22. Get User Recommendations

**Endpoint**: `GET /users/recommendations`

**Authentication**: Optional

**Query Parameters**:

- `limit`: Number of recommendations (default: 10)

**Response**:

```json
{
  "recommendations": [
    {
      "id": "user_id",
      "name": "Recommended User",
      "image": "profile_image_url",
      "reason": "Popular in your network"
    }
  ]
}
```

---

## Posts

### 23. Create Post

**Endpoint**: `POST /posts`

**Authentication**: Required

**Request Body**:

```json
{
  "content": "Post content text",
  "images": ["image_url_1", "image_url_2"],
  "hashtags": ["hashtag1", "hashtag2"],
  "visibility": "public|private|friends"
}
```

**Response**:

- **201 Created**: Post created

```json
{
  "id": "post_id",
  "content": "Post content",
  "author": {...},
  "createdAt": "2026-02-24T..."
}
```

---

### 24. Get Posts

**Endpoint**: `GET /posts`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page
- `sort`: Sort field (latest, popular, trending)

**Response**:

```json
{
  "posts": [...],
  "total": 1000,
  "page": 1
}
```

---

### 25. Get Post Details

**Endpoint**: `GET /posts/[postId]`

**Authentication**: Optional

**Response**:

```json
{
  "id": "post_id",
  "content": "Post content",
  "author": {...},
  "likes": 150,
  "comments": 25,
  "shares": 10,
  "createdAt": "2026-02-24T..."
}
```

---

### 26. Update Post

**Endpoint**: `PATCH /posts/[postId]`

**Authentication**: Required (post author)

**Request Body**:

```json
{
  "content": "Updated content",
  "hashtags": ["new_hashtag"]
}
```

**Response**:

- **200 OK**: Post updated

---

### 27. Delete Post

**Endpoint**: `DELETE /posts/[postId]`

**Authentication**: Required (post author or admin)

**Response**:

- **200 OK**: Post deleted

---

### 28. Like Post

**Endpoint**: `POST /posts/[postId]/like`

**Authentication**: Required

**Response**:

- **201 Created**: Post liked

```json
{
  "liked": true,
  "totalLikes": 151
}
```

---

### 29. Unlike Post

**Endpoint**: `DELETE /posts/[postId]/like`

**Authentication**: Required

**Response**:

- **200 OK**: Like removed

---

### 30. Get Post Comments

**Endpoint**: `GET /posts/[postId]/comments`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page
- `sort`: Sorting (latest, popular)

**Response**:

```json
{
  "comments": [...],
  "total": 25,
  "page": 1
}
```

---

### 31. Create Post Comment

**Endpoint**: `POST /posts/[postId]/comments`

**Authentication**: Required

**Request Body**:

```json
{
  "content": "Comment text",
  "replyTo": "parent_comment_id" // Optional
}
```

**Response**:

- **201 Created**: Comment created

---

### 32. Get Posts by Hashtag

**Endpoint**: `GET /posts/hashtag/[hashtag]`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page

**Response**:

```json
{
  "posts": [...],
  "hashtag": "recommended",
  "total": 500,
  "page": 1
}
```

---

### 33. Generate Post Ideas

**Endpoint**: `POST /posts/generate`

**Authentication**: Required

**Request Body**:

```json
{
  "topic": "Product launch",
  "style": "professional|casual|creative"
}
```

**Response**:

- **200 OK**: Generated post ideas

```json
{
  "ideas": ["Post idea 1", "Post idea 2", "Post idea 3"]
}
```

---

## Comments

### 34. Get Comment Details

**Endpoint**: `GET /comments/[commentId]`

**Authentication**: Optional

**Response**:

```json
{
  "id": "comment_id",
  "content": "Comment text",
  "author": {...},
  "post": {...},
  "likes": 10,
  "replies": 3,
  "createdAt": "2026-02-24T..."
}
```

---

### 35. Update Comment

**Endpoint**: `PATCH /comments/[commentId]`

**Authentication**: Required (comment author)

**Request Body**:

```json
{
  "content": "Updated comment text"
}
```

**Response**:

- **200 OK**: Comment updated

---

### 36. Delete Comment

**Endpoint**: `DELETE /comments/[commentId]`

**Authentication**: Required (comment author or admin)

**Response**:

- **200 OK**: Comment deleted

---

### 37. Get Comment Replies

**Endpoint**: `GET /comments/[commentId]/replies`

**Authentication**: Optional

**Response**:

```json
{
  "replies": [...],
  "total": 3
}
```

---

### 38. Create Comment Reply

**Endpoint**: `POST /comments/[commentId]/replies`

**Authentication**: Required

**Request Body**:

```json
{
  "content": "Reply text"
}
```

**Response**:

- **201 Created**: Reply created

---

### 39. Like Comment

**Endpoint**: `POST /comments/[commentId]/like`

**Authentication**: Required

**Response**:

- **201 Created**: Comment liked

---

### 40. Unlike Comment

**Endpoint**: `DELETE /comments/[commentId]/like`

**Authentication**: Required

**Response**:

- **200 OK**: Like removed

---

### 41. Get User Liked Comments

**Endpoint**: `GET /users/[userId]/liked-comments`

**Authentication**: Optional

**Response**:

```json
{
  "comments": [...],
  "total": 50
}
```

---

### 42. Get Liked Post

**Endpoint**: `GET /users/[userId]/liked-comments/[commentId]`

**Authentication**: Optional

**Response**:

```json
{
  "liked": true
}
```

---

### 43. Get User Liked Posts

**Endpoint**: `GET /users/[userId]/liked-posts`

**Authentication**: Optional

**Response**:

```json
{
  "posts": [...],
  "total": 100
}
```

---

### 44. Check if Post is Liked

**Endpoint**: `GET /users/[userId]/liked-posts/[postId]`

**Authentication**: Optional

**Response**:

```json
{
  "liked": true
}
```

---

## Videos

### 45. Upload Video

**Endpoint**: `POST /videos/upload`

**Authentication**: Required

**Request**: Multipart form data with video file

**Fields**:

- `file`: Video file (required)
- `title`: Video title (required)
- `description`: Video description
- `channelId`: Associated channel (optional)
- `thumbnail`: Custom thumbnail

**Response**:

- **201 Created**: Upload started

```json
{
  "jobId": "upload_job_id",
  "status": "processing",
  "videoId": "video_id",
  "message": "Video uploaded and queued for processing"
}
```

---

### 46. Get Videos

**Endpoint**: `GET /videos`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page
- `sort`: Sort field (latest, views, trending)
- `category`: Filter by category

**Response**:

```json
{
  "videos": [
    {
      "id": "video_id",
      "title": "Video Title",
      "description": "Video description",
      "thumbnail": "thumbnail_url",
      "duration": 300,
      "views": 1500,
      "likes": 100,
      "createdAt": "2026-02-24T..."
    }
  ],
  "total": 5000,
  "page": 1
}
```

---

### 47. Get Video Details

**Endpoint**: `GET /videos/[id]`

**Authentication**: Optional

**Response**:

```json
{
  "id": "video_id",
  "title": "Video Title",
  "description": "Video description",
  "url": "video_url",
  "thumbnail": "thumbnail_url",
  "duration": 300,
  "views": 1500,
  "likes": 100,
  "comments": 25,
  "author": {...},
  "channel": {...},
  "createdAt": "2026-02-24T...",
  "updatedAt": "2026-02-24T..."
}
```

---

### 48. Update Video

**Endpoint**: `PATCH /videos/[id]`

**Authentication**: Required (video author)

**Request Body**:

```json
{
  "title": "Updated Title",
  "description": "Updated description",
  "tags": ["tag1", "tag2"]
}
```

**Response**:

- **200 OK**: Video updated

---

### 49. Delete Video

**Endpoint**: `DELETE /videos/[id]`

**Authentication**: Required (video author or admin)

**Response**:

- **200 OK**: Video deleted

---

### 50. Record Video View

**Endpoint**: `POST /videos/[id]/view`

**Authentication**: Optional

**Request Body**:

```json
{
  "watchedSeconds": 150,
  "totalDuration": 300
}
```

**Response**:

- **200 OK**: View recorded

```json
{
  "totalViews": 1501
}
```

---

### 51. Like Video

**Endpoint**: `POST /videos/[id]/like`

**Authentication**: Required

**Response**:

- **201 Created**: Video liked

---

### 52. Unlike Video

**Endpoint**: `DELETE /videos/[id]/like`

**Authentication**: Required

**Response**:

- **200 OK**: Like removed

---

### 53. Get Video Comments

**Endpoint**: `GET /videos/[id]/comments`

**Authentication**: Optional

**Response**:

```json
{
  "comments": [...],
  "total": 25
}
```

---

### 54. Create Video Comment

**Endpoint**: `POST /videos/[id]/comments`

**Authentication**: Required

**Request Body**:

```json
{
  "content": "Comment text",
  "timestamp": 150 // Optional: comment at timestamp
}
```

**Response**:

- **201 Created**: Comment created

---

### 55. Get Video Comment

**Endpoint**: `GET /videos/[id]/comments/[commentId]`

**Authentication**: Optional

**Response**:

```json
{
  "id": "comment_id",
  "content": "Comment text",
  "author": {...},
  "timestamp": 150,
  "likes": 5
}
```

---

### 56. Update Video Comment

**Endpoint**: `PATCH /videos/[id]/comments/[commentId]`

**Authentication**: Required (comment author)

**Request Body**:

```json
{
  "content": "Updated comment"
}
```

**Response**:

- **200 OK**: Comment updated

---

### 57. Delete Video Comment

**Endpoint**: `DELETE /videos/[id]/comments/[commentId]`

**Authentication**: Required (comment author or admin)

**Response**:

- **200 OK**: Comment deleted

---

### 58. Like Video Comment

**Endpoint**: `POST /videos/[id]/comments/[commentId]/like`

**Authentication**: Required

**Response**:

- **201 Created**: Comment liked

---

### 59. Unlike Video Comment

**Endpoint**: `DELETE /videos/[id]/comments/[commentId]/like`

**Authentication**: Required

**Response**:

- **200 OK**: Like removed

---

### 60. Process Video

**Endpoint**: `POST /videos/process`

**Authentication**: Required (admin)

**Request Body**:

```json
{
  "videoId": "video_id",
  "action": "process|transcode|generateThumbnail"
}
```

**Response**:

- **200 OK**: Processing started

---

### 61. Get Video Watch History

**Endpoint**: `GET /videos/history/watch`

**Authentication**: Required

**Query Parameters**:

- `limit`: Number of videos to return

**Response**:

```json
{
  "history": [
    {
      "videoId": "video_id",
      "title": "Video Title",
      "watchedAt": "2026-02-24T...",
      "watchedSeconds": 150
    }
  ]
}
```

---

### 62. Get Recent Video Activity

**Endpoint**: `GET /videos/history/recent`

**Authentication**: Required

**Response**:

```json
{
  "activity": [...],
  "total": 20
}
```

---

### 63. Get Video Recommendations

**Endpoint**: `GET /videos/recommendations`

**Authentication**: Optional

**Query Parameters**:

- `limit`: Number of recommendations
- `category`: Filter by category

**Response**:

```json
{
  "recommendations": [
    {
      "id": "video_id",
      "title": "Recommended Video",
      "thumbnail": "thumbnail_url"
    }
  ]
}
```

---

## Channels

### 64. Request Channel

Channels are not created immediately. Both endpoints below file a `ChannelRequest` with status `PENDING`; the channel is created once an admin approves it.

**Endpoints**:

- `POST /channels/request`: Authentication required (used by the in-app create-channel dialog).
- `POST /channels/create`: Authentication optional (used by the public create-channel form). Guests must send `email` and `phone`; a guest account is created for them.

**Request Body**: `multipart/form-data`

- `name` (required): Channel name.
- `handle` (required): Letters, numbers and underscores only; stored lowercase. Must not match an existing channel or a pending request (enforced by a database constraint).
- `about`: Channel description.
- `category`: One of `GAMING`, `MUSIC`, `EDUCATION`, `ENTERTAINMENT`, `TECH`, `SPORTS`, `LIFESTYLE`, `NEWS`, `BUSINESS`, `SCIENCE`, `COOKING`, `TRAVEL`, `FITNESS`, `FASHION`, `ART`, `COMEDY`, `PETS`, `OTHER`. Defaults to `OTHER`.
- `avatar`, `banner`: Image files.
- `facebookUrl`, `youtubeUrl`, `instagramUrl`, `tiktokUrl`, `otherUrls`: Social links.
- `email`, `phone` (guests only): Required by `/channels/create` when not logged in.

**Response**:

- **200 OK**: Request submitted for approval

```json
{
  "success": true,
  "message": "Channel request submitted for approval",
  "requestId": 123
}
```

(`/channels/request` returns only `success` and `requestId`.)

- **400 Bad Request**: Missing or invalid field, invalid category, handle already taken, user already has a pending request or a channel
- **401 Unauthorized**: Not logged in (`/channels/request` only)
- **409 Conflict**: Guest email belongs to an existing account; log in and retry (`/channels/create` only)
- **500 Internal Server Error**: `{ "error": "Failed to create channel request" }`. Internal error details are logged server-side, not returned.

---

### 65. Get My Channel

**Endpoint**: `GET /channels/me`

**Authentication**: Required

**Response**:

```json
{
  "id": "channel_id",
  "name": "My Channel",
  "handle": "my_channel",
  "description": "Channel description",
  "subscribers": 1500,
  "totalViews": 50000
}
```

---

### 66. Get All Channels

**Endpoint**: `GET /channels`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page
- `category`: Filter by category

**Response**:

```json
{
  "channels": [...],
  "total": 500,
  "page": 1
}
```

---

### 67. Get Channel Details

**Endpoint**: `GET /channels/[handle]`

**Authentication**: Optional

**Response**:

```json
{
  "id": "channel_id",
  "name": "Channel Name",
  "handle": "channel_name",
  "description": "Description",
  "avatar": "avatar_url",
  "banner": "banner_url",
  "subscribers": 5000,
  "totalViews": 100000,
  "videoCount": 50
}
```

---

### 68. Update Channel

**Endpoint**: `PATCH /channels/update`

**Authentication**: Required (channel owner)

**Request Body**:

```json
{
  "name": "Updated Channel Name",
  "description": "Updated description",
  "category": "entertainment"
}
```

**Response**:

- **200 OK**: Channel updated

---

### 69. Delete Channel

**Endpoint**: `DELETE /channels/delete`

**Authentication**: Required (channel owner)

**Response**:

- **200 OK**: Channel deleted

---

### 70. Get Channel Videos

**Endpoint**: `GET /channels/[handle]/videos`

**Authentication**: Optional

**Query Parameters**:

- `page`: Page number
- `limit`: Results per page
- `sort`: Sort field

**Response**:

```json
{
  "videos": [...],
  "total": 50
}
```

---

### 71. Upload Channel Video

**Endpoint**: `POST /channels/upload-video`

**Authentication**: Required (channel member)

**Request**: Multipart form data with video file

**Response**:

- **201 Created**: Video uploaded

---

### 72. Subscribe to Channel

**Endpoint**: `POST /channels/[handle]/subscribe`

**Authentication**: Required

**Response**:

- **201 Created**: Subscribed

```json
{
  "subscribed": true,
  "totalSubscribers": 5001
}
```

---

### 73. Unsubscribe from Channel

**Endpoint**: `DELETE /channels/[handle]/subscribe`

**Authentication**: Required

**Response**:

- **200 OK**: Unsubscribed

---

### 74. Get Channel Recommendations

**Endpoint**: `GET /channels/recommendations`

**Authentication**: Optional

**Query Parameters**:

- `limit`: Number of recommendations

**Response**:

```json
{
  "recommendations": [...],
  "total": 10
}
```

---

## Analytics

### 75. Get Channel Overview

**Endpoint**: `GET /analytics/channel/me/overview`

**Authentication**: Required (channel owner)

**Query Parameters**:

- `period`: Time period (day, week, month, year)

**Response**:

```json
{
  "period": "month",
  "totalViews": 50000,
  "totalEngagement": 5000,
  "newSubscribers": 250,
  "averageViewDuration": 4.5,
  "topVideo": {...}
}
```

---

### 76. Get Channel Videos Analytics

**Endpoint**: `GET /analytics/channel/me/videos`

**Authentication**: Required (channel owner)

**Query Parameters**:

- `period`: Time period
- `sort`: Sort field (views, engagement)

**Response**:

```json
{
  "videos": [
    {
      "videoId": "video_id",
      "title": "Video Title",
      "views": 5000,
      "engagement": 500,
      "likes": 200,
      "comments": 150
    }
  ]
}
```

---

### 77. Get Video Analytics

**Endpoint**: `GET /analytics/video/[videoId]/overview`

**Authentication**: Required (video author)

**Query Parameters**:

- `period`: Time period

**Response**:

```json
{
  "videoId": "video_id",
  "title": "Video Title",
  "views": 10000,
  "engagement": 1000,
  "avgWatchDuration": 4.5,
  "retention": 65,
  "topCountries": ["US", "UK", "CA"]
}
```

---

### 78. Track Feature Usage

**Endpoint**: `POST /analytics/track/feature`

**Authentication**: Required

**Request Body**:

```json
{
  "feature": "feature_name",
  "action": "clicked|viewed|used",
  "metadata": {...}
}
```

**Response**:

- **200 OK**: Event tracked

---

### 79. Track User Session

**Endpoint**: `POST /analytics/track/session`

**Authentication**: Optional

**Request Body**:

```json
{
  "sessionId": "session_id",
  "duration": 300,
  "events": 15
}
```

**Response**:

- **200 OK**: Session tracked

---

### 80. Track Lifecycle Event

**Endpoint**: `POST /analytics/track/lifecycle`

**Authentication**: Optional

**Request Body**:

```json
{
  "event": "signup|login|logout|upgrade",
  "userId": "user_id",
  "properties": {...}
}
```

**Response**:

- **200 OK**: Event tracked

---

### 81. Get Engagement Analytics

**Endpoint**: `GET /analytics/engagement`

**Authentication**: Required

**Query Parameters**:

- `period`: Time period
- `metric`: Specific metric to track

**Response**:

```json
{
  "engagement": {
    "likes": 5000,
    "comments": 1500,
    "shares": 500,
    "followers": 250
  },
  "period": "month"
}
```

---

## Admin & Moderation

### 82. Get Moderation Users List

**Endpoint**: `GET /admin/moderation/users`

**Authentication**: Required (admin)

**Query Parameters**:

- `status`: Filter by status (active, banned, suspended, warned)
- `page`: Page number
- `limit`: Results per page

**Response**:

```json
{
  "users": [
    {
      "id": "user_id",
      "name": "User Name",
      "email": "user@example.com",
      "status": "suspended",
      "violationCount": 3,
      "lastAction": "2026-02-24T..."
    }
  ],
  "total": 50
}
```

---

### 83. Get User Moderation Details

**Endpoint**: `GET /admin/moderation/users/[id]`

**Authentication**: Required (admin)

**Response**:

```json
{
  "id": "user_id",
  "name": "User Name",
  "email": "user@example.com",
  "status": "active|suspended|banned|warned",
  "violations": [...],
  "actions": [
    {
      "type": "warning|suspension|ban",
      "reason": "Reason",
      "date": "2026-02-24T...",
      "admin": "admin_name"
    }
  ]
}
```

---

### 84. Warn User

**Endpoint**: `PATCH /admin/moderation/users/[id]/WARNED`

**Authentication**: Required (admin)

**Request Body**:

```json
{
  "reason": "Violation reason",
  "message": "Warning message to user"
}
```

**Response**:

- **200 OK**: User warned

---

### 85. Suspend User

**Endpoint**: `PATCH /admin/moderation/users/[id]/SUSPENDED`

**Authentication**: Required (admin)

**Request Body**:

```json
{
  "reason": "Suspension reason",
  "durationDays": 7,
  "message": "Suspension notice"
}
```

**Response**:

- **200 OK**: User suspended

---

### 86. Ban User

**Endpoint**: `PATCH /admin/moderation/users/[id]/BANNED`

**Authentication**: Required (admin)

**Request Body**:

```json
{
  "reason": "Ban reason",
  "permanent": true,
  "message": "Ban notice"
}
```

**Response**:

- **200 OK**: User banned

---

### 87. Unban User

**Endpoint**: `DELETE /admin/moderation/users/[id]/unban`

**Authentication**: Required (admin)

**Response**:

- **200 OK**: User unbanned

---

### 88. Get Moderation Stats

**Endpoint**: `GET /admin/moderation/stats`

**Authentication**: Required (admin)

**Query Parameters**:

- `period`: Time period

**Response**:

```json
{
  "totalReports": 150,
  "resolvedReports": 120,
  "pendingReports": 30,
  "usersWarned": 25,
  "usersSuspended": 10,
  "usersBanned": 5
}
```

---

### 89. Moderation Action

**Endpoint**: `POST /admin/moderation/action`

**Authentication**: Required (admin)

**Request Body**:

```json
{
  "contentId": "content_id",
  "contentType": "post|video|comment",
  "action": "remove|hide|flag",
  "reason": "Reason for action"
}
```

**Response**:

- **200 OK**: Action taken

---

### 90. Get Moderation Queue

**Endpoint**: `GET /admin/moderation`

**Authentication**: Required (admin)

**Query Parameters**:

- `status`: Filter by status

**Response**:

```json
{
  "reports": [...],
  "total": 30
}
```

---

### 91. Get Cache Stats

**Endpoint**: `GET /admin/cache-stats`

**Authentication**: Required (admin)

**Response**:

```json
{
  "cacheSize": 1024,
  "hits": 50000,
  "misses": 5000,
  "hitRate": 0.91,
  "ttl": 3600
}
```

---

### 92. Get Failed Jobs

**Endpoint**: `GET /admin/failed-jobs`

**Authentication**: Required (admin)

**Response**:

```json
{
  "jobs": [
    {
      "id": "job_id",
      "type": "video_processing",
      "status": "failed",
      "error": "Error message",
      "retries": 3,
      "createdAt": "2026-02-24T..."
    }
  ]
}
```

---

## AI Features

### 93. AI Image Caption

**Endpoint**: `POST /api/ai/image-caption`

**Authentication**: Required

**Request Body**:

```json
{
  "imageUrl": "url_to_image"
}
```

**Response**:

- **200 OK**: Caption generated

```json
{
  "caption": "Generated image caption",
  "confidence": 0.95
}
```

---

### 94. AI Video Metadata

**Endpoint**: `POST /api/ai/video-metadata`

**Authentication**: Required

**Request Body**:

```json
{
  "videoId": "video_id",
  "extractMetadata": true
}
```

**Response**:

- **200 OK**: Metadata extracted

```json
{
  "title": "Generated title",
  "description": "Generated description",
  "tags": ["tag1", "tag2"],
  "category": "technology"
}
```

---

### 95. AI Assist

**Endpoint**: `POST /api/ai/assist`

**Authentication**: Required

**Request Body**:

```json
{
  "prompt": "User prompt",
  "context": "surrounding context",
  "type": "write|brainstorm|improve"
}
```

**Response**:

- **200 OK**: AI assistance provided

```json
{
  "suggestion": "AI generated suggestion",
  "alternatives": ["alternative 1", "alternative 2"]
}
```

---

## Import & Integration

### 96. Create Import Job

**Endpoint**: `POST /import/import-jobs`

**Authentication**: Required

**Request Body**:

```json
{
  "source": "gdrive|dropbox|youtube",
  "sourceId": "source_identifier",
  "targetChannelId": "channel_id"
}
```

**Response**:

- **201 Created**: Import job created

```json
{
  "jobId": "import_job_id",
  "status": "pending",
  "itemsToImport": 50
}
```

---

### 97. Get Import Jobs

**Endpoint**: `GET /import/import-jobs`

**Authentication**: Required

**Response**:

```json
{
  "jobs": [
    {
      "jobId": "import_job_id",
      "source": "gdrive",
      "status": "processing",
      "progress": 50,
      "itemsImported": 25,
      "totalItems": 50
    }
  ]
}
```

---

### 98. Get Import Job Details

**Endpoint**: `GET /import/jobs/[jobId]`

**Authentication**: Required

**Response**:

```json
{
  "jobId": "import_job_id",
  "source": "gdrive",
  "status": "completed",
  "progress": 100,
  "itemsImported": 50,
  "errors": [],
  "completedAt": "2026-02-24T..."
}
```

---

## Other Features

### 99. Report Content

**Endpoint**: `POST /report`

**Authentication**: Required

**Request Body**:

```json
{
  "contentType": "post|video|user|comment",
  "contentId": "content_id",
  "reason": "harassment|spam|inappropriate|copyright",
  "description": "Detailed reason for report"
}
```

**Response**:

- **201 Created**: Report submitted

```json
{
  "reportId": "report_id",
  "status": "pending",
  "createdAt": "2026-02-24T..."
}
```

---

### 100. Get Subscriptions

**Endpoint**: `GET /subscriptions`

**Authentication**: Required

**Response**:

```json
{
  "subscriptions": [
    {
      "id": "subscription_id",
      "plan": "premium",
      "status": "active",
      "renewalDate": "2026-03-24T...",
      "amount": 9.99,
      "currency": "USD"
    }
  ]
}
```

---

### 101. Get Shorts Recommendations

**Endpoint**: `GET /shorts/recommendations`

**Authentication**: Optional

**Query Parameters**:

- `limit`: Number of recommendations

**Response**:

```json
{
  "shorts": [
    {
      "id": "short_id",
      "title": "Short Title",
      "duration": 60,
      "thumbnail": "thumbnail_url"
    }
  ]
}
```

---

### 102. Generate Completion

**Endpoint**: `POST /completion`

**Authentication**: Required

**Request Body**:

```json
{
  "text": "Text to complete",
  "type": "title|description|caption"
}
```

**Response**:

- **200 OK**: Completion generated

```json
{
  "completion": "Generated text",
  "alternatives": ["alt1", "alt2", "alt3"]
}
```

---

## Authentication & Authorization

### Authentication Methods

#### ⭐ CURRENT: Credentials-Based (Email + Password)

- Login with email and password via `POST /auth/login`
- JWT session tokens issued upon successful login
- Sent in `Authorization: Bearer <token>` header
- Expires after 24 hours
- Password reset via email

#### ⚠️ LEGACY: OAuth Providers (Deprecated)

- Google OAuth integration (no longer primary method)
- Other OAuth providers as previously configured
- Legacy sessions may still be valid

### Migration from OAuth to Credentials

If you were previously using OAuth:

1. Credentials-based login is now the recommended method
2. Use `POST /auth/register` to create an account with email/password
3. Use `POST /auth/login` to authenticate
4. Passwords are securely hashed with bcryptjs
5. JWT tokens handle session management

### Authentication Errors

- **401 Unauthorized**: Missing or invalid token
- **403 Forbidden**: Insufficient permissions
- **400 Bad Request**: Invalid request format

---

## Rate Limiting

Rate limits are applied per user/IP:

- **Default**: 100 requests per minute
- **Authenticated**: 200 requests per minute
- **Admin**: 500 requests per minute

**Headers**:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1708881600
```

---

## Error Handling

### Standard Error Response

```json
{
  "error": "Error message",
  "code": "ERROR_CODE",
  "details": [...],
  "timestamp": "2026-02-24T..."
}
```

### Common HTTP Status Codes

- **200 OK**: Request succeeded
- **201 Created**: Resource created
- **204 No Content**: Request succeeded, no response body
- **400 Bad Request**: Invalid request
- **401 Unauthorized**: Authentication required
- **403 Forbidden**: Insufficient permissions
- **404 Not Found**: Resource not found
- **409 Conflict**: Resource conflict (e.g., duplicate)
- **422 Unprocessable Entity**: Invalid data
- **429 Too Many Requests**: Rate limit exceeded
- **500 Internal Server Error**: Server error

---

## Pagination

### Query Parameters

- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20, max: 100)

### Response Format

```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 500,
    "totalPages": 25,
    "hasNext": true,
    "hasPrev": false
  }
}
```

---

## Timestamps

All timestamps are in ISO 8601 format:

```
2026-02-24T15:30:00.000Z
```

---

## Webhooks

Webhooks are available for:

- User events (signup, password change)
- Content events (post created, video uploaded)
- Moderation events (user banned, content removed)

Contact support to configure webhooks.

---

## SDK & Libraries

- **JavaScript/TypeScript**: Install via `npm install amanah-sdk`
- **Python**: Install via `pip install amanah`
- **Ruby**: Install via `gem install amanah`

---

## Support

For API support:

- **Documentation**: https://docs.amanah.app
- **GitHub Issues**: https://github.com/amanah/api/issues
- **Email**: api-support@amanah.app

---

## Version History

### v1 (Current)

- Initial API release
- 102 endpoints
- Full CRUD operations on all resources
- Advanced analytics
- AI-powered features

---

_Last Updated: February 24, 2026_
