# Analytics Gap Analysis: Current vs Required

**Date:** January 27, 2026  
**Purpose:** Compare existing data model against comprehensive SM analytics requirements

---

## Executive Summary

✅ **Strengths:** You have solid foundations in user identity, content, and basic engagement tracking  
⚠️ **Gaps:** Missing critical acquisition data, activation metrics, experiments framework, and notification tracking  
🎯 **Priority:** Focus on acquisition/referral data and activation tracking for immediate growth insights

---

## A) User (Identity + State)

### ✅ What You HAVE:

```prisma
User model includes:
- id (cuid) ✓
- createdAt ✓
- username, email, phoneNumber ✓
- Basic profile (name, bio, website, gender, birthDate) ✓
- moderationStatus (ACTIVE, WARNED, SUSPENDED, BANNED) ✓
- role (USER, MODERATOR, ADMIN) ✓
- suspendedUntil ✓
```

### ❌ What You're MISSING:

```
Critical missing fields:
- signup_method (email, phone, oauth, referral) ❌
- country / timezone ❌
- language(s) ❌
- account_status (active, dormant, churn_risk) - partially via moderationStatus ⚠️
- last_active_at ❌
- days_active_last_7 / 30 ❌
- trust_score / reputation_score ❌
```

**Impact:** Cannot segment users by acquisition channel or geographic patterns. No churn prediction capability.

**Fix Priority:** 🔴 HIGH - Add these to User model:

```prisma
signupMethod     String?  // 'email', 'phone', 'oauth_google', etc.
country          String?
timezone         String?
preferredLanguage String? @default("en")
lastActiveAt     DateTime?
daysActiveLast7  Int      @default(0)
daysActiveLast30 Int      @default(0)
trustScore       Float    @default(0.0) // 0-1 scale
```

---

## B) Content (Posts, Videos, Comments)

### ✅ What You HAVE:

```prisma
Post model:
- id, content, createdAt ✓
- userId (author) ✓
- visualMedia relation ✓
- embeddingId (vector DB) ✓
- moderationStatus ✓

Video model:
- id, title, description, duration ✓
- uploaderId ✓
- status, visibility ✓
- createdAt ✓
- moderationStatus ✓

VideoTag / VideoToTag (tagging system) ✓
```

### ❌ What You're MISSING:

```
Missing content metadata:
- language (per post/video) ❌
- topic_tags (manual or ML-generated) - VIDEO HAS, POST DOESN'T ⚠️
- sentiment_score ❌
- content_intent classification ❌
```

**Impact:** Cannot do language-based filtering, topic clustering, or sentiment analysis.

**Fix Priority:** 🟡 MEDIUM - Add to Post model:

```prisma
language         String?  @default("en")
topicTags        String[] // or relation to PostTag model
sentimentScore   Float?   // -1 to 1
contentIntent    String?  // 'question', 'announcement', 'discussion', etc.
```

---

## C) Interaction Events (THE MOST CRITICAL)

### ✅ What You HAVE:

```prisma
Event-based tracking:
- PostLike (userId, postId, createdAt) ✓
- CommentLike ✓
- VideoLike ✓
- VideoComment ✓
- Follow ✓
- VideoView (with ipHash, userAgent, userId nullable) ✓
- WatchHistory (progress, completed) ✓

ContentInteraction model ✓ - EXCELLENT!
- userId, contentType, contentId ✓
- interaction (VIEW, CLICK, LIKE, COMMENT, etc.) ✓
- timestamp ✓
- dwellTime, scrollDepth ✓
```

### ✅ STRONG FOUNDATION

You have **ContentInteraction** which is EXACTLY what's recommended! This is event-based, not counter-based.

### ⚠️ What Could Be IMPROVED:

```
Minor gaps:
- device_type (mobile, desktop) - exists in UserSession but not ContentInteraction ⚠️
- source (feed, profile, notification, external link) ❌
- share events - not tracked ❌
- save/bookmark events - not tracked ❌
- report tracking exists but not in ContentInteraction ⚠️
```

**Impact:** Cannot analyze device-specific engagement patterns or track virality (shares).

**Fix Priority:** 🟡 MEDIUM - Add to ContentInteraction:

```prisma
deviceType  String?  // 'mobile', 'desktop', 'tablet'
source      String?  // 'feed', 'profile', 'notification', 'search', 'external'
metadata    Json?    // flexible for future needs
```

---

## D) Acquisition & Referral Data ⚠️ CRITICAL GAP

### ❌ What You're MISSING:

```
NO acquisition tracking at all:
- acquisition_channel (organic, referral, paid, seo, social) ❌
- campaign_id ❌
- referral_user_id ❌
- referral_code ❌
- first_touch_source ❌
- last_touch_source ❌
- utm parameters ❌
```

**Impact:** 🔴 **YOU CANNOT ANSWER:**

- Which users bring other users?
- Which channels bring retained users?
- Which campaigns work?
- ROI of marketing spend

**Fix Priority:** 🔴 **CRITICAL** - Create new model:

```prisma
model UserAcquisition {
  id                  Int       @id @default(autoincrement())
  userId              String    @unique
  user                User      @relation(fields: [userId], references: [id], onDelete: Cascade)

  // Attribution
  acquisitionChannel  String?   // 'organic', 'referral', 'paid', 'seo', 'social'
  acquisitionSource   String?   // specific source (google, facebook, friend_invite)
  campaignId          String?
  referralCode        String?
  referredByUserId    String?   // who invited them

  // UTM tracking
  utmSource           String?
  utmMedium           String?
  utmCampaign         String?
  utmContent          String?
  utmTerm             String?

  // Touch points
  firstTouchSource    String?   // first interaction
  firstTouchTimestamp DateTime?
  lastTouchSource     String?   // last before signup
  lastTouchTimestamp  DateTime?

  // Device info at signup
  signupDeviceType    String?
  signupBrowser       String?
  signupIpCountry     String?

  createdAt           DateTime  @default(now())

  @@index([acquisitionChannel])
  @@index([referredByUserId])
}
```

---

## E) Activation Data (Aha Moment Tracking) ⚠️ PARTIAL

### ✅ What You HAVE:

```prisma
UserLifecycleEvent model ✓ - EXCELLENT!
- FIRST_POST ✓
- FIRST_VIDEO ✓
- FIRST_COMMENT ✓
- FIRST_FOLLOW ✓
- FIRST_LIKE ✓
- ONBOARDING_STARTED/COMPLETED ✓
```

### ✅ THIS IS ACTUALLY GOOD!

You have lifecycle tracking which covers activation.

### ⚠️ What Could Be IMPROVED:

```
Could add:
- time_to_activation (computed field) ⚠️
- activation_score (how activated are they 0-100) ❌
```

**Fix Priority:** 🟢 LOW - Add computed field:

```prisma
model UserEngagementMetrics {
  // Add:
  timeToActivation   Int?      // seconds from signup to first meaningful action
  activationScore    Int       @default(0) // 0-100 based on key actions completed
  isActivated        Boolean   @default(false)
  activatedAt        DateTime?
}
```

---

## F) Retention & Habit Signals ✅ GOOD

### ✅ What You HAVE:

```prisma
UserEngagementMetrics model - EXCELLENT! ✓
- totalSessionTime ✓
- avgSessionDuration ✓
- lastActiveAt ✓
- daysSinceLastActive ✓
- consecutiveDaysActive ✓ (streaks!)
- totalPosts, totalComments, totalLikes ✓
- totalVideosWatched, totalVideosUploaded ✓
- isAtRisk, riskScore, isChurned ✓

UserSession model:
- sessions tracking with duration ✓
- deviceType, browser, os ✓
```

### ✅ EXCELLENT COVERAGE

You have most habit signals tracked.

### ⚠️ Minor improvements:

```
Could add:
- sessions_per_day / sessions_per_week (aggregated) ⚠️
- content_consumption_rate (videos watched per day) ⚠️
- creator_vs_consumer_ratio ⚠️
```

**Fix Priority:** 🟢 LOW - These can be computed from existing data.

---

## G) Experiments (A/B Tests, Feature Flags) ❌ MISSING

### ❌ What You're MISSING:

```
NO experimentation framework:
- experiment_id ❌
- variant (A/B/C) ❌
- exposed_feature ❌
- outcome_metrics ❌
```

**Impact:** 🔴 Cannot run growth experiments scientifically.

**Fix Priority:** 🔴 HIGH - Create new models:

```prisma
model Experiment {
  id               Int       @id @default(autoincrement())
  name             String    @unique
  description      String?
  hypothesis       String?

  startDate        DateTime
  endDate          DateTime?
  status           ExperimentStatus @default(RUNNING)

  variants         ExperimentVariant[]
  exposures        ExperimentExposure[]

  // Success metrics to track
  primaryMetric    String    // 'retention_day_7', 'activation_rate', etc.
  secondaryMetrics String[]

  createdAt        DateTime  @default(now())
}

model ExperimentVariant {
  id             Int    @id @default(autoincrement())
  experimentId   Int
  experiment     Experiment @relation(fields: [experimentId], references: [id])

  name           String  // 'control', 'variant_a', 'variant_b'
  description    String?
  allocationPct  Int     // 0-100

  exposures      ExperimentExposure[]

  @@unique([experimentId, name])
}

model ExperimentExposure {
  id           Int       @id @default(autoincrement())
  experimentId Int
  experiment   Experiment @relation(fields: [experimentId], references: [id])
  variantId    Int
  variant      ExperimentVariant @relation(fields: [variantId], references: [id])
  userId       String

  exposedAt    DateTime  @default(now())

  // Outcome tracking (optional, can be computed from other events)
  converted    Boolean   @default(false)
  conversionAt DateTime?

  @@unique([experimentId, userId])
  @@index([variantId])
}

enum ExperimentStatus {
  DRAFT
  RUNNING
  PAUSED
  COMPLETED
  CANCELLED
}
```

---

## H) Notification & Trigger Data ⚠️ PARTIAL

### ✅ What You HAVE:

```prisma
Activity model (notifications):
- type (ActivityType enum) ✓
- sourceUser, targetUser ✓
- isNotificationActive, isNotificationRead ✓
- createdAt ✓
```

### ❌ What You're MISSING:

```
Missing notification tracking:
- trigger_type (why was notification sent) ⚠️ - partially via ActivityType
- sent_at vs created_at distinction ❌
- opened_at ❌
- clicked_at ❌
- resulting_action (what user did after notification) ❌
- notification_channel (push, email, in-app) ❌
```

**Impact:** Cannot optimize notification strategy or measure effectiveness.

**Fix Priority:** 🟡 MEDIUM - Extend Activity model or create NotificationEvent:

```prisma
model NotificationEvent {
  id               Int      @id @default(autoincrement())
  activityId       Int?     @unique // link to Activity if applicable

  userId           String
  notificationType String   // 'post_like', 'new_follower', 'trending_video'
  channel          String   // 'push', 'email', 'in_app'

  createdAt        DateTime @default(now())
  sentAt           DateTime?
  deliveredAt      DateTime?
  openedAt         DateTime?
  clickedAt        DateTime?

  resultingAction  String?  // what they did: 'viewed_post', 'followed_back', etc.

  @@index([userId, sentAt])
  @@index([notificationType])
}
```

---

## I) Topic Modeling & Intelligence ⚠️ PARTIAL

### ✅ What You HAVE:

```prisma
- VideoTag / VideoToTag (tagging for videos) ✓
- Post.embeddingId (vector DB reference) ✓
- Video has tags but Post doesn't ⚠️
```

### ❌ What You're MISSING:

```
Missing topic infrastructure:
- Topic model (centralized topic management) ❌
- confidence_score for tags ❌
- auto_generated vs manual distinction ❌
- semantic clustering ❌
```

**Fix Priority:** 🟡 MEDIUM - Create unified topic system:

```prisma
model Topic {
  id              Int      @id @default(autoincrement())
  name            String   @unique
  category        String?  // 'technology', 'entertainment', etc.
  description     String?

  posts           PostToTopic[]
  videos          VideoToTopic[]  // migrate from VideoToTag

  createdAt       DateTime @default(now())
}

model PostToTopic {
  id              Int     @id @default(autoincrement())
  postId          Int
  post            Post    @relation(fields: [postId], references: [id], onDelete: Cascade)
  topicId         Int
  topic           Topic   @relation(fields: [topicId], references: [id])

  confidence      Float   @default(1.0) // 0-1
  autoGenerated   Boolean @default(false)

  @@unique([postId, topicId])
}

// Similar for VideoToTopic (replace VideoToTag)
```

---

## J) Monetization & Value Signals ✅ PARTIAL

### ✅ What You HAVE:

```prisma
UserEngagementMetrics includes:
- totalFollowers ✓
- totalVideosUploaded ✓
- totalPosts ✓
```

### ⚠️ What Could Be ADDED:

```
Value signals for future monetization:
- creator_score (influence metric) ❌
- engagement_weight (quality of engagement) ❌
- content_velocity (virality) ❌
```

**Fix Priority:** 🟢 LOW - Add to UserEngagementMetrics:

```prisma
model UserEngagementMetrics {
  // Add:
  creatorScore         Float @default(0.0) // 0-1, based on content quality & reach
  averageEngagementRate Float @default(0.0) // likes+comments / followers
  contentVelocity      Float @default(0.0) // recent engagement rate
}
```

---

## Summary Scorecard

| Category                | Status             | Priority        |
| ----------------------- | ------------------ | --------------- |
| **User Identity**       | 🟡 Partial (60%)   | 🔴 HIGH         |
| **Content Metadata**    | 🟢 Good (75%)      | 🟡 MEDIUM       |
| **Interaction Events**  | 🟢 Excellent (90%) | 🟢 LOW          |
| **Acquisition Data**    | 🔴 Missing (0%)    | 🔴 **CRITICAL** |
| **Activation Tracking** | 🟢 Good (80%)      | 🟢 LOW          |
| **Retention Signals**   | 🟢 Excellent (90%) | 🟢 LOW          |
| **Experiments**         | 🔴 Missing (0%)    | 🔴 HIGH         |
| **Notifications**       | 🟡 Partial (50%)   | 🟡 MEDIUM       |
| **Topic Intelligence**  | 🟡 Partial (40%)   | 🟡 MEDIUM       |
| **Value Signals**       | 🟡 Partial (50%)   | 🟢 LOW          |

---

## Recommended Action Plan

### Phase 1 (Week 1-2): Critical Gaps 🔴

1. **Create UserAcquisition model** - Track where users come from
2. **Add signup_method, country, timezone to User** - Basic segmentation
3. **Create Experiment framework** - Enable A/B testing

### Phase 2 (Week 3-4): High Value 🟡

4. **Enhance notification tracking** - NotificationEvent model
5. **Unify topic system** - Topic model for posts + videos
6. **Add device_type + source to ContentInteraction** - Better context

### Phase 3 (Month 2): Optimization 🟢

7. **Add activation metrics to UserEngagementMetrics**
8. **Add creator_score and content_velocity**
9. **Add language + sentiment to Post model**

---

## Growth Questions You CAN Answer Now ✅

1. ✅ Why did this user stay? (UserEngagementMetrics)
2. ✅ What content causes engagement? (ContentInteraction)
3. ✅ What triggers posting? (UserLifecycleEvent)
4. ✅ Who is at risk of churning? (isAtRisk, riskScore)
5. ✅ What are viewing patterns? (WatchHistory, VideoView)

## Growth Questions You CANNOT Answer Yet ❌

1. ❌ **Where did users come from?** (No acquisition data)
2. ❌ **Which users bring other users?** (No referral tracking)
3. ❌ **Which campaigns work?** (No campaign attribution)
4. ❌ **Does feature X increase retention?** (No experiments)
5. ❌ **Which notifications drive engagement?** (No notification effectiveness data)
6. ❌ **What content goes viral and why?** (No virality metrics)

---

## Overall Assessment

**Your Current State: 65/100** 🟡

**Strengths:**

- ✅ Excellent event-based interaction tracking (ContentInteraction)
- ✅ Solid retention and churn prediction (UserEngagementMetrics)
- ✅ Good lifecycle event tracking (UserLifecycleEvent)
- ✅ Comprehensive session tracking (UserSession)

**Critical Gaps:**

- ❌ **Zero acquisition/referral tracking** ← This is costing you growth
- ❌ No experimentation framework
- ⚠️ Incomplete notification analytics
- ⚠️ Missing viral/sharing metrics

**Bottom Line:**
You have a solid analytics foundation for **retention analysis**, but you're blind to **acquisition and virality**. You can't answer "where do users come from?" or "which users are growth engines?" - these are critical for scaling.

**Recommended First Step:**
Implement the UserAcquisition model ASAP. This will unlock your ability to measure and optimize user acquisition, which is the #1 growth lever.
