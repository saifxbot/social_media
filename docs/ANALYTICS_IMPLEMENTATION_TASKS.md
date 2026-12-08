# Analytics Implementation Task Breakdown

**Project:** Close Analytics Capability Gaps  
**Start Date:** February 1, 2026  
**Target Completion:** May 30, 2026  
**Owner:** Engineering + Product

---

## Phase 1: Critical Gaps (Weeks 1-3) 🔴

### Epic 1: User Acquisition Tracking

#### Task 1.1: Design & Schema

- [ ] **Design UserAcquisition data model** (2 days)

  - Define all acquisition fields (channel, source, UTM params, referral)
  - Review with PM and Engineering Lead
  - Document schema in Prisma
  - **Owner:** Backend Lead
  - **Dependencies:** None
  - **Deliverable:** Updated schema.prisma with UserAcquisition model

- [ ] **Create database migration** (0.5 days)
  - Generate Prisma migration for UserAcquisition
  - Test migration in dev environment
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 1.1
  - **Deliverable:** Migration file in prisma/migrations/

#### Task 1.2: Backend Implementation

- [ ] **Implement acquisition tracking service** (3 days)

  - Create service to capture UTM parameters from signup flow
  - Add IP geolocation for country detection
  - Implement referral code generation and validation
  - Add timezone detection from user browser
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 1.1
  - **Deliverable:** src/lib/services/acquisitionTracking.ts

- [ ] **Update signup API endpoints** (2 days)

  - Modify signup endpoints to capture acquisition data
  - Extract and store UTM parameters from request
  - Link referral codes to referrer user
  - Store signup method (email/oauth/phone)
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 1.2 (service)
  - **Deliverable:** Updated auth.ts and signup routes

- [ ] **Create referral code generation API** (1 day)
  - Endpoint to generate unique referral codes
  - Endpoint to get user's referral stats
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 1.2
  - **Deliverable:** /api/referral endpoints

#### Task 1.3: Frontend Integration

- [ ] **Add UTM parameter capture** (1 day)

  - Capture UTM params from URL on landing
  - Store in localStorage for signup completion
  - Pass to signup API
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 1.2
  - **Deliverable:** src/lib/utils/utmTracking.ts

- [ ] **Build referral invite UI** (2 days)

  - User profile section showing referral code
  - Copy-to-clipboard functionality
  - Social share buttons with UTM-tagged links
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 1.2
  - **Deliverable:** src/components/ReferralInvite.tsx

- [ ] **Add signup method tracking** (1 day)
  - Track which OAuth provider or email was used
  - Send to backend during signup
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 1.2
  - **Deliverable:** Updated signup components

#### Task 1.4: Analytics Dashboard

- [ ] **Create acquisition analytics queries** (2 days)

  - Top acquisition channels query
  - Referral leaderboard query
  - Campaign performance by channel
  - Geographic distribution
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 1.2
  - **Deliverable:** src/lib/queries/acquisitionAnalytics.ts

- [ ] **Build admin acquisition dashboard** (3 days)
  - Acquisition channel breakdown (pie chart)
  - Daily signups by source (line chart)
  - Top referrers table
  - Geographic heat map
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 1.4 (queries)
  - **Deliverable:** src/app/admin/analytics/acquisition/page.tsx

---

### Epic 2: Experimentation Framework

#### Task 2.1: Design & Schema

- [ ] **Design experiment data models** (2 days)

  - Experiment, ExperimentVariant, ExperimentExposure models
  - Define experiment lifecycle states
  - Review with PM on metrics to track
  - **Owner:** Backend Lead + PM
  - **Dependencies:** None
  - **Deliverable:** Schema design doc + Prisma models

- [ ] **Create experiment migrations** (0.5 days)
  - Generate and test migrations
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 2.1
  - **Deliverable:** Migration files

#### Task 2.2: Core Experiment Infrastructure

- [ ] **Build experiment assignment service** (3 days)

  - User variant assignment algorithm (consistent hashing)
  - Variant allocation logic (e.g., 50/50 split)
  - Exposure logging
  - Cache layer for performance
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 2.1
  - **Deliverable:** src/lib/services/experimentation.ts

- [ ] **Create experiment configuration API** (2 days)

  - CRUD endpoints for experiments
  - Start/stop/pause experiment endpoints
  - Get user variant endpoint
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 2.2 (service)
  - **Deliverable:** src/app/api/experiments/ routes

- [ ] **Implement feature flag system** (2 days)
  - Check if feature is enabled for user
  - Integration with experiment variants
  - Default fallback behavior
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 2.2
  - **Deliverable:** src/lib/featureFlags.ts

#### Task 2.3: Frontend Integration

- [ ] **Create experiment React hook** (1 day)

  - useExperiment() hook to get variant
  - Automatic exposure logging
  - Loading states
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 2.2
  - **Deliverable:** src/hooks/useExperiment.ts

- [ ] **Create feature flag React hook** (1 day)
  - useFeatureFlag() hook
  - Component-level feature toggling
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 2.2
  - **Deliverable:** src/hooks/useFeatureFlag.ts

#### Task 2.4: Experiment Management Dashboard

- [ ] **Build experiment creation UI** (3 days)

  - Form to create new experiments
  - Define variants and allocation
  - Set primary/secondary metrics
  - Start/end dates
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 2.2
  - **Deliverable:** src/app/admin/experiments/new/page.tsx

- [ ] **Build experiment results dashboard** (3 days)
  - List of active/past experiments
  - Per-variant metrics comparison
  - Statistical significance calculation
  - Winner declaration
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 2.2
  - **Deliverable:** src/app/admin/experiments/page.tsx

#### Task 2.5: Metrics Integration

- [ ] **Create outcome tracking service** (2 days)
  - Track experiment outcomes (conversion events)
  - Link user actions to active experiments
  - Calculate success metrics per variant
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 2.2
  - **Deliverable:** src/lib/services/experimentMetrics.ts

---

### Epic 3: Enhanced User Model

#### Task 3.1: Schema Updates

- [ ] **Add missing User fields** (1 day)

  - signupMethod, country, timezone, preferredLanguage
  - lastActiveAt, daysActiveLast7, daysActiveLast30
  - trustScore
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Updated User model in schema.prisma

- [ ] **Create migration** (0.5 days)
  - Generate and test migration
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 3.1
  - **Deliverable:** Migration file

#### Task 3.2: Backend Services

- [ ] **Create user activity tracking service** (2 days)

  - Update lastActiveAt on each session
  - Calculate daysActiveLast7/30 daily (cron job)
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 3.1
  - **Deliverable:** src/lib/services/userActivity.ts

- [ ] **Implement trust score calculation** (2 days)
  - Initial trust score algorithm
  - Factors: account age, engagement, reports, violations
  - Update trust score periodically
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 3.1
  - **Deliverable:** src/lib/services/trustScore.ts

#### Task 3.3: Integration

- [ ] **Update signup flow for new fields** (1 day)
  - Capture country, timezone on signup
  - Set signupMethod from auth provider
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 3.1
  - **Deliverable:** Updated signup endpoints

---

## Phase 2: Growth Optimization (Weeks 4-8) 🟡

### Epic 4: Notification Intelligence

#### Task 4.1: Schema & Backend

- [ ] **Design NotificationEvent model** (1 day)

  - Track sent/delivered/opened/clicked timestamps
  - Link to notification channel (push/email/in-app)
  - Track resulting actions
  - **Owner:** Backend Lead
  - **Dependencies:** None
  - **Deliverable:** Schema design

- [ ] **Create notification tracking service** (3 days)

  - Log notification sends
  - Track opens and clicks
  - Link to user actions post-notification
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 4.1
  - **Deliverable:** src/lib/services/notificationTracking.ts

- [ ] **Update Activity model integration** (2 days)
  - Link Activity to NotificationEvent
  - Track which activities become notifications
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 4.1
  - **Deliverable:** Updated Activity relations

#### Task 4.2: Analytics

- [ ] **Build notification analytics queries** (2 days)

  - Open rates by notification type
  - Click-through rates
  - Time-to-open distribution
  - Resulting action analysis
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 4.1
  - **Deliverable:** src/lib/queries/notificationAnalytics.ts

- [ ] **Create notification dashboard** (3 days)
  - Notification performance metrics
  - Type-by-type breakdown
  - User engagement lift analysis
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 4.2
  - **Deliverable:** src/app/admin/analytics/notifications/page.tsx

#### Task 4.3: Optimization

- [ ] **Implement notification frequency caps** (2 days)
  - Rate limiting per user
  - Smart batching of similar notifications
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 4.1
  - **Deliverable:** Notification service updates

---

### Epic 5: Virality & Sharing Metrics

#### Task 5.1: Share Tracking

- [ ] **Add share interaction types** (1 day)

  - Update ContentInteraction enum with SHARE types
  - Track share destination (Twitter, Facebook, WhatsApp, etc.)
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Updated ContentInteraction model

- [ ] **Implement share tracking API** (2 days)
  - Endpoint to log share events
  - Track share source (which button/feature)
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 5.1
  - **Deliverable:** /api/tracking/share endpoint

#### Task 5.2: Frontend Integration

- [ ] **Add share tracking to share buttons** (2 days)

  - Track shares on posts, videos
  - Log share destination
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 5.1
  - **Deliverable:** Updated share components

- [ ] **Build viral content indicators** (2 days)
  - Show "trending" badge on viral content
  - Display share count
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 5.1
  - **Deliverable:** Updated content cards

#### Task 5.3: Viral Analytics

- [ ] **Create virality metrics calculations** (3 days)

  - K-factor calculation (invites per user)
  - Viral coefficient per content
  - Share velocity (shares over time)
  - Attribution: which content drove signups
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 5.1, Epic 1 (acquisition)
  - **Deliverable:** src/lib/services/viralityMetrics.ts

- [ ] **Build virality dashboard** (3 days)
  - Overall K-factor metric
  - Top viral content leaderboard
  - Share funnel visualization
  - Viral loop analysis
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 5.3
  - **Deliverable:** src/app/admin/analytics/virality/page.tsx

---

### Epic 6: Content Intelligence

#### Task 6.1: Topic System

- [ ] **Create unified Topic model** (2 days)

  - Topic, PostToTopic, VideoToTopic models
  - Include confidence scores
  - Auto-generated vs manual flag
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Updated schema with Topic models

- [ ] **Migrate VideoTag to Topic system** (2 days)
  - Data migration from VideoTag to Topic
  - Update video tagging to use new system
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 6.1
  - **Deliverable:** Migration script + updated video routes

#### Task 6.2: ML Integration (Optional)

- [ ] **Design topic classification pipeline** (3 days)

  - Research ML model for topic extraction
  - Design integration with content creation
  - **Owner:** ML Engineer / Backend Engineer
  - **Dependencies:** Task 6.1
  - **Deliverable:** Design doc

- [ ] **Implement auto-tagging service** (5 days)
  - Extract topics from post/video content
  - Assign confidence scores
  - **Owner:** ML Engineer
  - **Dependencies:** Task 6.2 (design)
  - **Deliverable:** src/lib/services/topicClassification.ts

#### Task 6.3: Content Metadata

- [ ] **Add language field to Post model** (1 day)

  - Add language field
  - Auto-detect language on creation
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Updated Post model

- [ ] **Add sentiment analysis (optional)** (3 days)
  - Integrate sentiment analysis service
  - Store sentiment score on posts
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Sentiment tracking service

---

## Phase 3: Advanced Features (Weeks 9-16) 🟢

### Epic 7: Enhanced Engagement Metrics

#### Task 7.1: UserEngagementMetrics Enhancements

- [ ] **Add activation metrics** (2 days)

  - timeToActivation, activationScore, isActivated, activatedAt
  - Calculate activation score based on key actions
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Updated UserEngagementMetrics model

- [ ] **Add creator value metrics** (2 days)
  - creatorScore, averageEngagementRate, contentVelocity
  - Calculate creator influence score
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Creator metrics service

#### Task 7.2: Analytics Dashboards

- [ ] **Build user segmentation dashboard** (4 days)

  - Segment by acquisition channel
  - Segment by country/language
  - Cohort analysis
  - **Owner:** Frontend Engineer
  - **Dependencies:** Epic 1, Epic 3
  - **Deliverable:** src/app/admin/analytics/segments/page.tsx

- [ ] **Build creator leaderboard** (2 days)
  - Top creators by engagement
  - Creator value metrics display
  - **Owner:** Frontend Engineer
  - **Dependencies:** Task 7.1
  - **Deliverable:** src/app/admin/creators/leaderboard/page.tsx

---

### Epic 8: Content Interaction Enhancements

#### Task 8.1: Extended Interaction Tracking

- [ ] **Add device_type and source to ContentInteraction** (1 day)

  - Add fields to model
  - Capture from request context
  - **Owner:** Backend Engineer
  - **Dependencies:** None
  - **Deliverable:** Updated ContentInteraction model

- [ ] **Update interaction logging** (2 days)
  - Pass device type from frontend
  - Track source (feed, profile, notification, search)
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 8.1
  - **Deliverable:** Updated tracking endpoints

#### Task 8.2: Advanced Analytics

- [ ] **Build device-specific analytics** (2 days)

  - Engagement by device type
  - Mobile vs desktop patterns
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 8.1
  - **Deliverable:** Device analytics queries

- [ ] **Build source attribution analysis** (2 days)
  - Which sources drive most engagement
  - Notification effectiveness
  - **Owner:** Backend Engineer
  - **Dependencies:** Task 8.1
  - **Deliverable:** Source analytics queries

---

## Testing & Documentation

### Epic 9: Testing

- [ ] **Unit tests for acquisition tracking** (2 days)
- [ ] **Integration tests for experiment framework** (2 days)
- [ ] **E2E tests for signup with UTM params** (1 day)
- [ ] **Load tests for analytics queries** (2 days)

### Epic 10: Documentation

- [ ] **Document acquisition tracking setup** (1 day)
- [ ] **Document experiment framework usage** (1 day)
- [ ] **Create analytics dashboard user guide** (1 day)
- [ ] **Document new API endpoints** (2 days)

---

## Task Summary

| Epic                         | Tasks        | Est. Days    | Priority    |
| ---------------------------- | ------------ | ------------ | ----------- |
| Epic 1: Acquisition          | 13 tasks     | 18 days      | 🔴 Critical |
| Epic 2: Experiments          | 11 tasks     | 19 days      | 🔴 Critical |
| Epic 3: User Model           | 6 tasks      | 7 days       | 🔴 Critical |
| Epic 4: Notifications        | 6 tasks      | 13 days      | 🟡 High     |
| Epic 5: Virality             | 7 tasks      | 13 days      | 🟡 High     |
| Epic 6: Content Intelligence | 8 tasks      | 16 days      | 🟡 Medium   |
| Epic 7: Enhanced Metrics     | 4 tasks      | 10 days      | 🟢 Low      |
| Epic 8: Content Enhancements | 4 tasks      | 7 days       | 🟢 Low      |
| Epic 9: Testing              | 4 tasks      | 7 days       | All phases  |
| Epic 10: Documentation       | 4 tasks      | 5 days       | All phases  |
| **TOTAL**                    | **67 tasks** | **115 days** |             |

---

## Resource Planning

**Phase 1 (3 weeks):**

- 1 Backend Lead (50% time)
- 1 Senior Backend Engineer (100% time)
- 1 Frontend Engineer (100% time)
- 1 PM (25% time for review/planning)

**Phase 2 (5 weeks):**

- 1 Senior Backend Engineer (100% time)
- 1 Frontend Engineer (100% time)

**Phase 3 (8 weeks):**

- 1 Backend Engineer (50% time)
- 1 Frontend Engineer (50% time)
- 1 ML Engineer (optional, 50% time)

---

## Milestones

- [ ] **Milestone 1:** Acquisition tracking live (Week 3)

  - Can track signup sources and referrals
  - Basic acquisition dashboard available

- [ ] **Milestone 2:** Experiment framework live (Week 3)

  - Can create and run A/B tests
  - Basic experiment dashboard available

- [ ] **Milestone 3:** Notification tracking live (Week 6)

  - Can measure notification effectiveness
  - Dashboard shows open/click rates

- [ ] **Milestone 4:** Virality metrics live (Week 8)

  - Can track K-factor and viral content
  - Virality dashboard available

- [ ] **Milestone 5:** All Phase 1-2 complete (Week 8)

  - Analytics maturity score: 85+/100

- [ ] **Milestone 6:** Full implementation complete (Week 16)
  - Analytics maturity score: 95+/100

---

## Risk Mitigation

| Risk                                    | Impact | Mitigation                                  |
| --------------------------------------- | ------ | ------------------------------------------- |
| Schema changes break existing code      | High   | Comprehensive testing, gradual rollout      |
| Analytics queries slow down DB          | Medium | Add indexes, use read replicas              |
| Frontend tracking increases bundle size | Low    | Lazy load analytics code                    |
| Experiment framework complexity         | Medium | Start simple, iterate                       |
| Resource availability                   | High   | Prioritize Phase 1, defer Phase 3 if needed |

---

## Success Metrics

**After Phase 1 (Week 3):**

- ✓ 100% of signups have acquisition source
- ✓ At least 1 experiment running
- ✓ Can answer: "Where do our users come from?"

**After Phase 2 (Week 8):**

- ✓ Can measure K-factor
- ✓ Notification open rate visible
- ✓ 5+ experiments run with results

**After Phase 3 (Week 16):**

- ✓ Analytics maturity score: 95/100
- ✓ Marketing spend optimized (30% CAC reduction)
- ✓ Product velocity doubled (10+ experiments/month)

---

## Next Steps

1. **Review tasks with engineering team** (This week)
2. **Assign owners for Phase 1 tasks** (This week)
3. **Create sprint plan for first 3 weeks** (This week)
4. **Kick off Epic 1 & 2** (Next week)

**Ready to start?** Let's begin with Epic 1, Task 1.1: Design UserAcquisition data model.
