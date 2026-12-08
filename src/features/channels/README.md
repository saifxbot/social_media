# Channels Feature

## Overview

Manages video channels, subscriptions, video uploads, and video-related functionality.

## Structure

```
channels/
├── hooks/
│   ├── useChannelMutations.ts           # Create/update channels
│   ├── useSubscribedChannelsQuery.ts    # Fetch subscribed channels
│   └── useVideoUpload.ts                # Video upload functionality
├── services/
│   └── VideoCleanupService.ts           # Server-side video cleanup (API routes only)
└── README.md
```

## Hooks

### `useChannelMutations`

Manages channel creation and updates.

**Usage:**

```typescript
import { useChannelMutations } from '@/features/channels';

const { createChannelMutation, updateChannelMutation } = useChannelMutations();

createChannelMutation.mutate({
  name: 'My Channel',
  description: 'Channel description',
});
```

**Features:**

- Channel creation
- Channel updates
- Thumbnail management
- Analytics tracking

### `useSubscribedChannelsQuery`

Fetches channels the user is subscribed to.

**Usage:**

```typescript
import { useSubscribedChannelsQuery } from '@/features/channels';

const { data: channels, isLoading } = useSubscribedChannelsQuery();
```

**Returns:**

- List of subscribed channels
- Channel metadata
- Subscriber counts
- Latest videos

### `useVideoUpload`

Handles video file uploads with progress tracking.

**Usage:**

```typescript
import { useVideoUpload } from '@/features/channels';

const { uploadVideo, uploadProgress, isUploading, error } = useVideoUpload();

await uploadVideo({
  file: videoFile,
  title: 'Video Title',
  description: 'Video description',
  channelId: 'channel-id',
});
```

**Features:**

- Multi-part upload support
- Progress tracking (0-100%)
- File validation
- Thumbnail generation
- Video processing queue
- Error handling & retry

**Video Specs:**

- Max size: 2GB
- Formats: MP4, MOV, AVI, MKV
- Processing: Server-side transcoding
- Storage: S3/Bunny CDN

## Services

### `VideoCleanupService`

**Server-side only** - Used in API routes for video cleanup and processing.

**Usage:**

```typescript
// In API route only
import { VideoCleanupService } from '@/features/channels/services/VideoCleanupService';

await VideoCleanupService.cleanupFailedUpload(videoId);
```

**Note:** Do NOT import services from the barrel export. Import directly:

```typescript
import { VideoCleanupService } from '@/features/channels/services/VideoCleanupService';
```

## Related Components

- `@/components/channel` - UI components (ChannelCard, VideoPlayer, etc.)
- `@/components/videos` - Video-related components

## API Routes

- `POST /api/channels` - Create channel
- `PATCH /api/channels/:id` - Update channel
- `GET /api/channels/:id` - Get channel
- `POST /api/channels/upload-video` - Upload video
- `GET /api/videos` - List videos
- `GET /api/videos/:id` - Get video
- `POST /api/channels/:id/subscribe` - Subscribe to channel
- `DELETE /api/channels/:id/subscribe` - Unsubscribe

## State Management

- Query keys: `['channels']`, `['videos']`, `['subscriptions']`
- Upload progress state
- Video processing status
- Subscription status

## Video Upload Flow

1. File validation (size, format)
2. Generate pre-signed upload URL
3. Multi-part upload with progress tracking
4. Server-side processing (transcoding, thumbnail)
5. Video marked as ready
6. Analytics tracking

## Video Processing

- **Transcoding**: Multiple quality levels (360p, 720p, 1080p)
- **Thumbnails**: Auto-generated at multiple timestamps
- **Metadata**: Duration, resolution, aspect ratio
- **CDN**: Delivered via CDN for performance

## Analytics Events

- `video_upload_started`
- `video_upload_completed`
- `video_upload_failed`
- `channel_created`
- `channel_subscribed`

## Dependencies

- `@tanstack/react-query` - Data fetching
- `@/hooks/useAnalyticsTracking` - Analytics
- `@/hooks/useToast` - Notifications
- `bullmq` - Video processing queue
