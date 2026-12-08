# Business Pages Feature

Halal business profiles on Amanah. Owners create and manage a page, publish posts, and track performance. Other users can discover pages, follow them, and view their content.

---

## Quick links

| Screen | URL |
|--------|-----|
| Create a page | `/pages/create` |
| Your pages (owner hub) | `/pages/your-pages` |
| Discover pages | `/pages/discover` |
| Followed pages | `/pages/followed` |
| Page profile | `/pages/[id]` |
| Owner dashboard | `/pages/[id]/dashboard` |
| Owner insights | `/pages/[id]/insights` |

Menu entry points live in the main sidebar (`MenuBar`): **Create Page**, **Discover Pages**, **Your Pages**, **Followed Pages**.

---

## Who can do what

| Action | Owner | Follower | Other user |
|--------|-------|----------|------------|
| Create a page | Yes | — | — |
| Edit page details | Yes | — | — |
| Upload logo / cover | Yes | — | — |
| View page profile | Yes | Yes | Yes (if approved) |
| Follow / unfollow | Yes | Yes | Yes |
| Create posts | Yes (approved only) | — | — |
| View dashboard / insights | Yes | — | — |
| Delete page | Yes | — | — |

---

## Page lifecycle

Every new page starts as **PENDING** and goes through moderation before it is fully active.

| Status | Meaning | What works |
|--------|---------|------------|
| **PENDING** | Awaiting review | Owner can view and edit. Cannot post. Not shown in Discover. |
| **APPROVED** | Live | Verified badge. Can post. Appears in Discover. View tracking enabled. |
| **REJECTED** | Not approved | Owner sees rejection badge. Cannot post. Not in Discover. |

**On create:** text fields are checked for prohibited terms (alcohol, gambling, etc.). Copy tells users to expect AI + human review within 24–48 hours.

**Approval today:** `POST /api/business-pages/[id]/approve` (admin or owner for dev). There is a **Dev: Approve Page** button on the owner dashboard while status is PENDING. No dedicated admin UI yet.

---

## User flows

### 1. Create a page

1. Go to `/pages/create`.
2. Complete the 5-step wizard:
   - Requirements (guidelines checkboxes)
   - Basic info (name, category, about)
   - Media (logo, cover)
   - Contact & location (phone, website, address, open hours)
   - Review & submit
3. Submit → `POST /api/business-pages` (multipart form).
4. Page is created with status **PENDING**.
5. Redirect to **Your Pages**.

### 2. Manage your pages

**Your Pages** (`/pages/your-pages`) lists every page you own.

Each card shows:
- Name, category, status badge
- **Followers**, **Total Posts**, **Inbox** (inbox count not wired yet)
- **Create Post** → opens page with compose dialog (`?compose=1`)
- **Dashboard** → `/pages/[id]/dashboard`
- **Insights** → `/pages/[id]/insights`
- **Remove page** (⋯ menu) → deletes page and all its posts

### 3. View a page (public profile)

`/pages/[id]` is the main profile, similar to a social business page.

**Tabs:** All · About · Photos · Videos · Followers · Mentions

**Visitors:** Follow, Message, browse posts.

**Owner extras:** post composer, logo/cover editors, link to dashboard.

**Query param:** `?compose=1` opens the create-post dialog on load.

### 4. Owner dashboard

`/pages/[id]/dashboard` — owner only (others redirect to profile).

Shows:
- Followers, views, reach, messages, health score
- Post performance and moderation summary
- Quick actions (create post, upload photo)
- AI post suggestions
- Recent posts

Data: `GET /api/analytics/business-pages/[id]/overview`

### 5. Owner insights

`/pages/[id]/insights` — owner only.

Sections (via `?section=`):
- **views** — trend chart, content breakdown, most viewed posts
- **engagement** — likes, comments, messages
- **audience** — follower split
- **community** — followers gained, messages

Content filter (via `?tab=`): `all` · `posts` · `photos` · `videos`

Example: `/pages/[id]/insights?section=views&tab=posts`

Data: `GET /api/analytics/business-pages/[id]/insights?tab=all`

### 6. Discover & follow

**Discover** (`/pages/discover`):
- Lists **approved** pages you do not own
- Sorted by followers
- Follow inline; dismiss is saved in localStorage

**Followed** (`/pages/followed`):
- Pages you follow (`GET /api/business-pages/followed`)

**Follow toggle:** `POST /api/business-pages/[id]/follow`

Followed pages’ **public** posts also appear in the user feed (`GET /api/users/[userId]/feed`).

### 7. Posts

- Created from profile, dashboard, or Your Pages card
- Dialog: `BusinessPageCreatePostDialog` (text, up to 10 media files, visibility, modesty filter, AI assist)
- API: `POST /api/business-pages/[id]/posts`
- **Requires page status APPROVED**
- Posts use the shared `Post` model with `businessPageId`

**Visibility:**
| Value | Who can see |
|-------|-------------|
| `PUBLIC` | Everyone |
| `PRIVATE` | Owner only |

---

## API reference

### Business pages

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/business-pages` | List current user's pages |
| POST | `/api/business-pages` | Create page |
| GET | `/api/business-pages/discover` | Suggested pages to follow |
| GET | `/api/business-pages/followed` | Pages the user follows |
| GET | `/api/business-pages/[id]` | Page detail + posts preview |
| PUT | `/api/business-pages/[id]` | Update page (owner) |
| DELETE | `/api/business-pages/[id]` | Delete page (owner) |
| POST | `/api/business-pages/[id]/approve` | Approve or reject |
| POST | `/api/business-pages/[id]/follow` | Toggle follow |
| GET | `/api/business-pages/[id]/followers` | Paginated followers |
| GET | `/api/business-pages/[id]/posts` | Paginated posts |
| POST | `/api/business-pages/[id]/posts` | Create post (owner, approved) |
| POST | `/api/business-pages/[id]/view` | Increment view count |
| POST | `/api/business-pages/[id]/logo` | Upload logo |
| POST | `/api/business-pages/[id]/cover-photo` | Upload cover |

### Analytics (owner only)

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/api/analytics/business-pages/[id]/overview` | Dashboard metrics |
| GET | `/api/analytics/business-pages/[id]/insights?tab=all` | Insights metrics |

---

## Data model (Prisma)

**`BusinessPage`** — profile fields, status, halal certification, `followersCount`, `viewsCount`, relations to posts and follows.

**`BusinessPageFollow`** — unique `(userId, pageId)` follow records.

**`Post.businessPageId`** — links a post to a business page (optional FK).

Schema: `prisma/schema.prisma` (`BusinessPage`, `BusinessPageFollow`).

---

## Code map

### Routes (UI)

```
src/app/(protected)/pages/
├── create/page.tsx          # Create wizard
├── your-pages/page.tsx      # Owner list
├── discover/page.tsx        # Discover feed
├── followed/page.tsx        # Followed list
└── [id]/
    ├── page.tsx             # Public profile
    ├── dashboard/page.tsx   # Owner dashboard
    └── insights/page.tsx    # Owner analytics
```

### API

```
src/app/api/business-pages/
├── route.ts
├── discover/route.ts
├── followed/route.ts
└── [id]/
    ├── route.ts
    ├── approve/route.ts
    ├── follow/route.ts
    ├── followers/route.ts
    ├── posts/route.ts
    ├── view/route.ts
    ├── logo/route.ts
    └── cover-photo/route.ts

src/app/api/analytics/business-pages/[id]/
├── overview/route.ts
└── insights/route.ts
```

### Components

```
src/components/pages/
├── PagesScreenHeader.tsx           # Search header for list pages
├── PageCreatePreview.tsx           # Live preview on create
├── BusinessPageTabNav.tsx          # Profile tabs
├── BusinessPageAboutSection.tsx    # About tab content
├── BusinessPageCoverPhotoEditor.tsx
├── BusinessPageLogoEditor.tsx
├── BusinessPagePostComposer.tsx    # Composer trigger
├── BusinessPageCreatePostDialog.tsx
├── BusinessPagePostCard.tsx
├── BusinessPagePostMediaCarousel.tsx
├── BusinessPagePostFiltersDialog.tsx
├── BusinessPageFollowersList.tsx
├── BusinessPageMoreMenu.tsx
├── BusinessPageAIPostSuggestions.tsx
├── BusinessPageOpenHoursPicker.tsx
└── PageManageSidebar.tsx           # Dashboard / insights sidebar
```

### Hooks & context

| File | Role |
|------|------|
| `src/hooks/useBusinessPageTracking.ts` | Page views + post impressions |
| `src/hooks/useBusinessPageAnalytics.ts` | Dashboard data (React Query) |
| `src/hooks/useBusinessPageInsights.ts` | Insights data (React Query) |
| `src/hooks/useBusinessPageCreatePost.ts` | Open global post modal |
| `src/hooks/useWriteBusinessPagePostMutation.ts` | Publish post mutation |
| `src/contexts/BusinessPageCreatePostContext.tsx` | Global post dialog provider |

### Lib helpers

```
src/lib/businessPage/
├── businessPagePosts.ts      # Post serialization
├── followers.ts              # Follower API types
├── uploadBusinessPageImage.ts
├── postFilters.ts            # Date, content type, sort, media, keyword filters for feed
└── postMentions.ts           # @mention detection

src/lib/businessPagePostVisibility.ts
src/lib/analytics/business-page-metrics.ts
src/lib/analytics/business-page-insights.ts
```

---

## Architecture (high level)

```
User UI (pages/*)
       ↓
API (/api/business-pages/*, /api/analytics/*)
       ↓
┌──────────────┬─────────────┬──────────────┐
│   Prisma     │ ClickHouse  │  Bunny CDN   │
│ (pages,      │ (analytics  │ (logo, cover, │
│  posts,      │  events)    │  post media) │
│  follows)    │             │              │
└──────────────┴─────────────┴──────────────┘
```

---

## Not built yet / placeholders

- **Promote** — removed from page cards; was disabled pending integration
- **Inbox count** on Your Pages cards — shows `0` until messaging is wired to the list API
- **Admin approval UI** — use API or dev approve on dashboard
- **PageManageSidebar** items (Content Planner, Messages, Team, Promotions) — UI placeholders

---

## Local development tips

1. Create a page → approve it (dashboard dev button or approve API).
2. Only **APPROVED** pages can receive new posts and appear in Discover.
3. Post composer is global: `BusinessPageCreatePostProvider` in `Providers.tsx`.
4. Analytics fall back to Postgres when ClickHouse is unavailable (`source` field in insights response).

---

## Related docs

- [API Quick Reference](./API_QUICK_REFERENCE.md)
- [Analytics tracking](./ANALYTICS_TRACKING_IMPLEMENTATION.md)
- [Posts feature](../src/features/posts/README.md)
