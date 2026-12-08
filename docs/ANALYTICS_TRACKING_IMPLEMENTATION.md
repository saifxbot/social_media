# Analytics Tracking Implementation

## Overview

Complete Phase 1 analytics tracking system has been implemented to understand user behavior, engagement patterns, and churn indicators.

## Tracking Points Added

### 1. **Automatic Tracking** (src/app/(protected)/layout.tsx)

- ✅ Page view tracking on all protected routes
- ✅ Session tracking with device/browser detection
- ✅ Automatic session start/end management

### 2. **Post Creation** (src/hooks/mutations/useWritePostMutations.ts)

- ✅ Tracks when users create posts
- ✅ Tracks first post milestone
- Event: `post_create`
- Lifecycle: `FIRST_POST`

### 3. **Video Uploads** (src/hooks/useVideoUpload.ts)

- ✅ Tracks successful video uploads
- ✅ Includes file metadata (size, duration)
- ✅ Tracks first video milestone
- Event: `video_upload`
- Lifecycle: `FIRST_VIDEO`

### 4. **Comments** (src/hooks/mutations/useCreateCommentMutations.ts)

- ✅ Tracks comment creation
- ✅ Tracks first comment milestone
- Event: `comment_create`
- Lifecycle: `FIRST_COMMENT`

### 5. **Post Likes** (src/hooks/mutations/usePostLikesMutations.ts)

- ✅ Tracks when users like posts
- ✅ Tracks first like milestone
- Event: `post_like`
- Lifecycle: `FIRST_LIKE`

### 6. **User Follows** (src/hooks/mutations/useFollowsMutations.ts)

- ✅ Tracks when users follow others
- ✅ Tracks first follow milestone
- Event: `user_follow`
- Lifecycle: `FIRST_FOLLOW`

## Analytics Dashboard

### Access

Navigate to **Admin Portal > User Engagement** or directly visit `/admin/analytics/engagement`

### Features

1. **Key Metrics**

   - Daily Active Users (DAU)
   - Weekly Active Users (WAU)
   - Monthly Active Users (MAU)
   - Average Session Duration

2. **Engagement Trends**

   - 30-day engagement trend chart
   - Visual representation of user activity

3. **Feature Usage**

   - Top 5 most used features
   - Usage count bar chart

4. **At-Risk Users**
   - Users with risk scores > 50
   - Displays: username, risk score, last active, days inactive
   - Automatic risk calculation based on:
     - Days since last session
     - Engagement frequency
     - Content creation patterns

## Database Schema

### New Tables

- `UserSession` - Session tracking with device info
- `UserEngagementMetrics` - Aggregated user metrics
- `FeatureUsageEvent` - Feature interaction tracking
- `UserLifecycleEvent` - User milestone tracking
- `UserFeedback` - User feedback collection
- `ContentInteraction` - Content engagement tracking

## API Endpoints

### Tracking Endpoints

- `POST /api/analytics/track/session` - Track sessions
- `POST /api/analytics/track/feature` - Track feature usage
- `POST /api/analytics/track/lifecycle` - Track user milestones

### Analytics Endpoints

- `GET /api/analytics/engagement` - Fetch dashboard data (admin only)

## Usage

### Client-Side Tracking

The tracking hook is automatically initialized in the protected layout, no manual setup needed.

### Manual Tracking (if needed)

```typescript
import { trackFeature, trackLifecycle } from '@/hooks/useAnalyticsTracking';

// Track feature usage
trackFeature('feature_name', 'action_type', { optional: 'metadata' });

// Track lifecycle events
trackLifecycle('FIRST_POST');
```

## Risk Score Algorithm

Users are automatically assigned risk scores based on:

- **Days inactive**: Weight 40% (0-4 days = 0 points, 14+ days = 100 points)
- **Engagement frequency**: Weight 30% (inverse of daily average actions)
- **Session consistency**: Weight 30% (inverse of daily average sessions)

Risk scores range from 0-100:

- 0-30: Engaged user
- 31-50: Normal user
- 51-70: At risk
- 71-100: High churn risk

## Next Steps (Future Phases)

### Phase 2: Content Performance

- Content interaction tracking
- Content lifecycle analysis
- Virality metrics

### Phase 3: User Feedback

- In-app feedback collection
- Sentiment analysis
- Feature request tracking

### Phase 4: Advanced Analytics

- Cohort analysis
- Retention curves
- Funnel analysis
- A/B testing framework

## Testing

1. Log in as an admin user
2. Perform tracked actions:
   - Create a post
   - Upload a video
   - Like a post
   - Comment on a post
   - Follow a user
3. Navigate to `/admin/analytics/engagement`
4. Verify data appears in the dashboard

## Notes

- All tracking is done client-side via API calls
- Session tracking uses localStorage for persistence
- Analytics dashboard auto-refreshes every 60 seconds
- Risk scores are recalculated on every engagement metric update
- Admin-only access to analytics endpoints
