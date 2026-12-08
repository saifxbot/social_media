# Current Metrics & Analytics in System

**Date:** February 3, 2026  
**Status:** Inventory of existing analytics capabilities

---

## 1. User Engagement Metrics

### UserEngagementMetrics Model

**Purpose:** Track overall user engagement and activity patterns

**Metrics Available:**

- `totalSessionTime` - Lifetime seconds on platform
- `avgSessionDuration` - Average seconds per session
- `lastActiveAt` - Last activity timestamp
- `daysSinceLastActive` - Days since last activity
- `consecutiveDaysActive` - Streak of consecutive active days

**Engagement Depth:**

- `totalPageViews` - All-time page views
- `totalPosts` - Total posts created
- `totalComments` - Total comments made
- `totalLikes` - Total likes given
- `totalVideosWatched` - Videos watched count
- `totalVideosUploaded` - Videos uploaded count
- `totalFollowers` - Follower count
- `totalFollowing` - Following count

**Churn Indicators:**

- `isAtRisk` - Boolean flag for at-risk users
- `riskScore` - 0-100 churn risk score
- `isChurned` - Boolean flag for churned users
- `churnedAt` - Timestamp of churn
- `churnReason` - Reason for churn

**Relation:** One-to-one with User

---

## 2. User Session Tracking

### UserSession Model

**Purpose:** Track individual user sessions with device and navigation data

**Metrics Available:**

- `startTime` - Session start timestamp
- `endTime` - Session end timestamp
- `duration` - Session duration in seconds
- `pageViews` - Pages viewed in session

**Device Context:**

- `deviceType` - mobile, desktop, tablet
- `browser` - Browser used
- `os` - Operating system

**Navigation Data:**

- `entryPage` - First page in session
- `exitPage` - Last page in session
- `referrer` - Where user came from

**Relation:** Many-to-one with User

---

## 3. Feature Usage Tracking

### FeatureUsageEvent Model

**Purpose:** Track usage of specific platform features

**Metrics Available:**

- `feature` - Feature name ('video_upload', 'post_create', 'comment', 'search', 'ai_assist')
- `action` - Action type ('click', 'view', 'complete', 'cancel')
- `metadata` - JSON for additional context
- `timestamp` - When feature was used

**Relation:** Many-to-one with User

**Indexed By:** userId + feature, timestamp, feature + timestamp

---

## 4. User Lifecycle Events

### UserLifecycleEvent Model

**Purpose:** Track major milestones in user journey

**Events Tracked:**

- `SIGNUP_COMPLETED` - User completed registration
- `ONBOARDING_STARTED` - User began onboarding
- `ONBOARDING_COMPLETED` - User finished onboarding
- `PROFILE_COMPLETED` - User completed profile
- `FIRST_POST` - User created first post
- `FIRST_VIDEO` - User uploaded first video
- `FIRST_COMMENT` - User made first comment
- `FIRST_FOLLOW` - User followed someone
- `FIRST_LIKE` - User liked content
- `INACTIVE_7_DAYS` - User inactive for 7 days
- `INACTIVE_14_DAYS` - User inactive for 14 days
- `INACTIVE_30_DAYS` - User inactive for 30 days
- `INACTIVE_90_DAYS` - User inactive for 90 days
- `REACTIVATED` - User returned after inactivity
- `ACCOUNT_DELETED` - User deleted account

**Metrics Available:**

- `eventType` - Type of lifecycle event
- `timestamp` - When event occurred
- `metadata` - JSON for additional context

**Relation:** Many-to-one with User

---

## 5. Content Interaction Tracking

### ContentInteraction Model

**Purpose:** Track detailed user interactions with content

**Content Types:**

- `POST` - Social media posts
- `VIDEO` - Video content
- `COMMENT` - Comments on posts/videos
- `PROFILE` - User profiles
- `CHANNEL` - Video channels

**Interaction Types:**

- `VIEW` - Viewed content
- `CLICK` - Clicked on content
- `LIKE` - Liked content
- `COMMENT` - Commented on content
- `SHARE` - Shared content
- `SAVE` - Saved/bookmarked content
- `SKIP` - Skipped content
- `REPORT` - Reported content
- `PLAY_VIDEO` - Started playing video
- `PAUSE_VIDEO` - Paused video
- `COMPLETE_VIDEO` - Watched video to completion

**Metrics Available:**

- `contentType` - Type of content interacted with
- `contentId` - ID of specific content
- `interaction` - Type of interaction
- `timestamp` - When interaction occurred
- `dwellTime` - Seconds spent viewing (nullable)
- `scrollDepth` - Percentage scrolled 0-100 (nullable)

**Relation:** Many-to-one with User

**Indexed By:** userId + timestamp, contentType + contentId, timestamp

---

## 6. Video-Specific Metrics

### VideoStats Model

**Purpose:** Aggregate statistics per video

**Metrics Available:**

- `views` - Total view count
- `likes` - Total like count
- `comments` - Total comment count
- `updatedAt` - Last update timestamp

**Relation:** One-to-one with Video

---

### VideoDailyAnalytics Model

**Purpose:** Daily breakdown of video performance

**Metrics Available:**

- `date` - Date of analytics
- `views` - Views on this day
- `watchTime` - Total watch time in seconds
- `likes` - Likes on this day
- `comments` - Comments on this day

**Relation:** Many-to-one with Video

**Indexed By:** videoId + date (unique), date

---

### VideoView Model

**Purpose:** Individual video view events

**Metrics Available:**

- `videoId` - Video being viewed
- `userId` - User viewing (nullable for guests)
- `ipHash` - Hashed IP for guest tracking
- `userAgent` - Browser user agent
- `createdAt` - View timestamp

**Relation:** Many-to-one with Video and User

**Indexed By:** videoId, videoId + userId (unique)

---

### WatchHistory Model

**Purpose:** Track video watch progress per user

**Metrics Available:**

- `lastWatchedAt` - Last time video was watched
- `progress` - Seconds watched
- `completed` - Boolean if video was completed

**Relation:** User + Video (unique per user-video pair)

---

## 7. Engagement Actions (Event-Based)

### PostLike Model

**Purpose:** Track post likes

**Metrics Available:**

- `userId` - User who liked
- `postId` - Post that was liked
- `createdAt` - When like occurred

**Constraints:** Unique per userId + postId

---

### CommentLike Model

**Purpose:** Track comment likes

**Metrics Available:**

- `userId` - User who liked
- `commentId` - Comment that was liked
- `createdAt` - When like occurred

**Constraints:** Unique per userId + commentId

---

### VideoLike Model

**Purpose:** Track video likes

**Metrics Available:**

- `userId` - User who liked
- `videoId` - Video that was liked
- `createdAt` - When like occurred

**Constraints:** Unique per videoId + userId

---

### VideoCommentLike Model

**Purpose:** Track video comment likes

**Metrics Available:**

- `userId` - User who liked
- `commentId` - Video comment that was liked
- `createdAt` - When like occurred

**Constraints:** Unique per commentId + userId

---

## 8. Social Graph Metrics

### Follow Model

**Purpose:** Track follow relationships

**Metrics Available:**

- `followerId` - User who is following
- `followingId` - User being followed

**Constraints:** Unique per followerId + followingId

**Relation:** Self-referential on User (follower/following)

---

### Subscription Model

**Purpose:** Track channel subscriptions

**Metrics Available:**

- `channelId` - Channel being subscribed to
- `userId` - User subscribing
- `createdAt` - Subscription timestamp

**Constraints:** Unique per channelId + userId

---

## 9. Activity & Notifications

### Activity Model

**Purpose:** Track user activities and notifications

**Activity Types:**

- `CREATE_FOLLOW` - Someone followed user
- `POST_LIKE` - Someone liked post
- `POST_MENTION` - User mentioned in post
- `CREATE_COMMENT` - Someone commented
- `COMMENT_MENTION` - User mentioned in comment
- `COMMENT_LIKE` - Someone liked comment
- `CREATE_REPLY` - Someone replied to comment
- `REPLY_MENTION` - User mentioned in reply
- `REPLY_LIKE` - Someone liked reply

**Metrics Available:**

- `type` - Activity type
- `sourceId` - ID of source entity
- `targetId` - ID of target entity
- `sourceUserId` - User who triggered activity
- `targetUserId` - User receiving notification
- `isNotificationActive` - If notification is active
- `isNotificationRead` - If notification was read
- `createdAt` - Activity timestamp

---

## 10. User Feedback

### UserFeedback Model

**Purpose:** Collect user feedback and surveys

**Feedback Types:**

- `GENERAL` - General feedback
- `BUG_REPORT` - Bug reports
- `FEATURE_REQUEST` - Feature requests
- `EXIT_SURVEY` - Exit survey on account deletion
- `NPS_SURVEY` - Net Promoter Score survey
- `SATISFACTION` - Satisfaction survey

**Metrics Available:**

- `feedbackType` - Type of feedback
- `rating` - 1-5 star rating (nullable)
- `comment` - Text feedback
- `reasonForLeaving` - Why user is leaving
- `submittedAt` - Submission timestamp
- `page` - Page where submitted
- `userAgent` - Browser info

**Relation:** Many-to-one with User (nullable)

---

## 11. Moderation & Safety Metrics

### Report Model

**Purpose:** Track content reports

**Metrics Available:**

- `targetType` - VIDEO, VIDEO_COMMENT, POST, COMMENT, CHANNEL, USER
- `targetId` - ID of reported entity
- `reason` - SPAM, HATE, HARASSMENT, SEXUAL, VIOLENCE, SCAM, COPYRIGHT, OTHER
- `description` - Report details
- `reporterId` - User who reported
- `status` - PENDING, UNDER_REVIEW, RESOLVED, DISMISSED
- `priorityScore` - Priority score (0+)
- `createdAt` - Report timestamp
- `reviewedAt` - Review timestamp

**Indexed By:** status, priorityScore, reviewedAt

---

### ModerationAction Model

**Purpose:** Track moderator actions

**Action Types:**

- `HIDE_CONTENT`
- `DELETE_CONTENT`
- `WARN_USER`
- `SUSPEND_USER`
- `BAN_USER`
- `RESTORE_CONTENT`
- `UNBAN_USER`

**Metrics Available:**

- `actionType` - Type of action taken
- `targetType` - Type of entity acted upon
- `targetId` - ID of entity
- `moderatorId` - Moderator who acted
- `note` - Action notes
- `createdAt` - Action timestamp

---

### UserViolation Model

**Purpose:** Track user policy violations

**Metrics Available:**

- `userId` - User who violated
- `reason` - Violation reason
- `actionTaken` - Moderation action taken
- `createdAt` - Violation timestamp

---

### SpamSignal Model

**Purpose:** Automated spam detection signals

**Metrics Available:**

- `targetType` - Type of content
- `targetId` - Content ID
- `score` - Spam score 0-100
- `reason` - Why flagged as spam
- `createdAt` - Detection timestamp

---

## 12. Content Metadata

### Post Model

**Tracking Fields:**

- `createdAt` - Post creation time
- `moderationStatus` - ACTIVE, HIDDEN, REMOVED_BY_ADMIN, SUSPENDED
- `embeddingId` - Vector DB reference for semantic search

---

### Video Model

**Tracking Fields:**

- `status` - UPLOADING, PROCESSING, READY, FAILED
- `visibility` - PUBLIC, PRIVATE, UNLISTED
- `duration` - Video duration in seconds
- `createdAt` - Upload time
- `moderationStatus` - Moderation state

---

### VisualMedia Model (NSFW Tracking)

**Metrics Available:**

- `isBlurred` - If content is blurred
- `moderationScore` - NSFW confidence 0-1
- `moderationCategory` - 'nsfw' | 'normal'
- `moderationModel` - Model used for moderation
- `moderatedAt` - When moderation ran
- `uploadedAt` - Upload timestamp

---

## 13. User Profile Data

### User Model

**Current Tracking Fields:**

- `createdAt` - Account creation date
- `role` - USER, MODERATOR, ADMIN
- `moderationStatus` - ACTIVE, WARNED, SUSPENDED, BANNED
- `suspendedUntil` - Suspension end date

---

## Summary: Metrics Coverage

### ✅ What We Track Well:

1. **User Engagement** - Comprehensive engagement metrics
2. **Session Behavior** - Detailed session tracking
3. **Content Interactions** - Event-based interaction tracking
4. **Video Analytics** - Detailed video performance
5. **Lifecycle Events** - Major user milestones
6. **Feature Usage** - Which features are used
7. **Social Actions** - Likes, follows, comments
8. **Moderation** - Reports, violations, actions
9. **Churn Risk** - Risk scoring and flags

### ❌ What We DON'T Track:

1. **Acquisition Source** - Where users come from
2. **Referral Attribution** - Who invited whom
3. **Campaign Tracking** - UTM parameters, campaign performance
4. **A/B Experiments** - No experiment framework
5. **Notification Effectiveness** - Opens, clicks, conversions
6. **Share/Virality** - Share events not tracked
7. **Device Context in Interactions** - Missing in ContentInteraction
8. **Source Attribution** - Feed vs profile vs notification
9. **Geographic Data** - No country/timezone tracking
10. **Language Preferences** - Not tracked
11. **Trust/Reputation Scores** - Not calculated
12. **Activation Metrics** - Time-to-activation not tracked
13. **Creator Value Scores** - No creator scoring

---

## Data Access Patterns

### Real-Time Metrics:

- User session duration
- Current active users
- Recent interactions
- Live video views

### Aggregated Metrics:

- Daily video analytics
- User engagement summaries
- Video statistics

### Event Streams:

- Content interactions
- Feature usage events
- Lifecycle events
- Activity/notifications

---

## Analytics Queries Currently Possible

### User Analytics:

✅ Who is at risk of churning?
✅ What is user engagement level?
✅ How many consecutive days active?
✅ Total posts/videos/comments per user
✅ Session duration patterns

### Content Analytics:

✅ Video view counts
✅ Video watch time
✅ Like/comment counts
✅ Daily performance trends
✅ Completion rates (video)

### Platform Analytics:

✅ Feature usage patterns
✅ Device/browser breakdown (sessions)
✅ Lifecycle event distribution
✅ Moderation action volume
✅ Report volume by type

### Social Analytics:

✅ Follow relationships
✅ Network growth
✅ Comment threads
✅ Like patterns

---

## Analytics Queries NOT Currently Possible

### Acquisition:

❌ Which channel brings most users?
❌ What is CAC by channel?
❌ Who refers the most users?
❌ Campaign ROI

### Retention:

❌ Retention by acquisition channel
❌ Cohort retention curves
❌ Time to activation

### Growth:

❌ K-factor / viral coefficient
❌ Which content drives signups?
❌ Share velocity
❌ Growth loops

### Experiments:

❌ A/B test results
❌ Feature impact on retention
❌ Variant performance comparison

### Engagement:

❌ Notification open rates
❌ Click-through rates
❌ Source of engagement (feed vs profile)
❌ Device-specific engagement patterns

---

## Database Tables with Metrics

| Model                 | Records Expected      | Query Frequency |
| --------------------- | --------------------- | --------------- |
| ContentInteraction    | Millions              | Very High       |
| UserSession           | Hundreds of thousands | High            |
| FeatureUsageEvent     | Millions              | High            |
| UserLifecycleEvent    | Moderate              | Medium          |
| VideoView             | Millions              | Very High       |
| VideoDailyAnalytics   | Thousands             | Medium          |
| UserEngagementMetrics | One per user          | High            |
| PostLike              | Millions              | Medium          |
| VideoLike             | Millions              | Medium          |
| Activity              | Millions              | High            |
| Report                | Thousands             | Low             |
| UserFeedback          | Thousands             | Low             |

---

## Performance Considerations

### Indexed Fields:

- UserSession: userId + startTime, startTime
- FeatureUsageEvent: userId + feature, timestamp, feature + timestamp
- UserLifecycleEvent: userId + eventType, timestamp, eventType + timestamp
- ContentInteraction: userId + timestamp, contentType + contentId, timestamp
- VideoDailyAnalytics: videoId + date, date
- VideoView: videoId, videoId + userId
- Report: status, priorityScore, reviewedAt

### Heavy Write Tables:

- ContentInteraction (every interaction)
- FeatureUsageEvent (every feature use)
- VideoView (every view)
- UserSession (every session)

### Read-Heavy Tables:

- UserEngagementMetrics (frequent queries)
- VideoStats (displayed on every video)
- VideoDailyAnalytics (dashboard queries)

---

## Recommendations for Optimization

1. **Partition ContentInteraction by date** - Archive old data
2. **Use read replicas for analytics queries** - Reduce load on primary DB
3. **Cache UserEngagementMetrics** - Update async
4. **Aggregate VideoView to VideoDailyAnalytics nightly** - Reduce query load
5. **Archive old UserSession data** - Keep last 90 days hot

---

## Next Steps to Close Gaps

See [ANALYTICS_IMPLEMENTATION_TASKS.md](./ANALYTICS_IMPLEMENTATION_TASKS.md) for full task breakdown.

**Priority 1:** Add UserAcquisition model to track where users come from  
**Priority 2:** Add Experiment framework for A/B testing  
**Priority 3:** Enhance notification tracking with effectiveness metrics
