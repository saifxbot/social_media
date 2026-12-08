# Amanah Application Structure

## Overview

A Next.js social media platform with feature-based architecture for Islamic content sharing.

## Full Application Structure

```
src/
├── app/                                    # Next.js App Router
│   ├── (auth)/                            # Authentication routes
│   │   ├── login/
│   │   ├── register/
│   │   └── UserAuthForm.tsx
│   ├── (protected)/                       # Protected routes (require auth)
│   │   ├── [username]/                    # User profile pages
│   │   │   ├── (follow)/
│   │   │   │   ├── followers/
│   │   │   │   └── following/
│   │   │   └── (tabs)/
│   │   │       ├── about/
│   │   │       ├── page.tsx               # Profile posts
│   │   │       └── videos/
│   │   ├── activity/
│   │   ├── discover/
│   │   ├── feed/
│   │   ├── notifications/
│   │   ├── posts/
│   │   │   └── hashtag/[hashtag]/
│   │   ├── search/
│   │   └── videos/
│   ├── (setup)/                           # First-time user setup
│   │   └── setup/
│   ├── (unprotected)/                     # Public routes
│   ├── admin/                             # Admin dashboard
│   │   ├── analytics/
│   │   ├── moderation/
│   │   └── videos/
│   ├── api/                               # API Routes
│   │   ├── auth/
│   │   ├── posts/
│   │   ├── comments/
│   │   ├── users/
│   │   ├── videos/
│   │   ├── channels/
│   │   ├── analytics/
│   │   └── ai/
│   ├── layout.tsx                         # Root layout
│   └── globals.css                        # Global styles
│
├── components/                            # UI Components (Presentation Layer)
│   ├── activity/                          # Activity feed components
│   │   ├── ActivityFeed.tsx
│   │   ├── ActivityItem.tsx
│   │   └── index.ts
│   ├── ai/                                # AI feature components
│   │   ├── AIPostSuggestions.tsx
│   │   └── index.ts
│   ├── channel/                           # Channel components
│   │   ├── ChannelCard.tsx
│   │   ├── SubscribeButton.tsx
│   │   └── index.ts
│   ├── comments/                          # Comment components
│   │   ├── Comment.tsx
│   │   ├── Comments.tsx
│   │   ├── CommentContent.tsx
│   │   ├── CommentCreate.tsx
│   │   ├── CommentReply.tsx
│   │   ├── CommentReplies.tsx
│   │   └── index.ts
│   ├── discovery/                         # Discovery/explore components
│   │   ├── DiscoverFilters.tsx
│   │   ├── DiscoverProfiles.tsx
│   │   ├── DiscoverSearch.tsx
│   │   └── index.ts
│   ├── feed/                              # Feed components
│   │   ├── FeedFilter.tsx
│   │   ├── FeedTabs.tsx
│   │   └── index.ts
│   ├── posts/                             # Post components
│   │   ├── CreatePostDialog.tsx
│   │   ├── CreatePostModalLauncher.tsx
│   │   ├── CreatePostOptions.tsx
│   │   ├── CreatePostSort.tsx
│   │   ├── CreatePostSortItem.tsx
│   │   ├── Post.tsx
│   │   ├── PostImageBlurred.tsx
│   │   ├── PostOptions.tsx
│   │   ├── Posts.tsx
│   │   ├── PostSkeleton.tsx
│   │   ├── PostVisualMedia.tsx
│   │   ├── PostVisualMediaContainer.tsx
│   │   └── index.ts
│   ├── profile/                           # Profile components
│   │   ├── EditProfileForm.tsx
│   │   ├── ProfileActionButtons.tsx
│   │   ├── ProfileBlock.tsx
│   │   ├── ProfileCompletionBanner.tsx
│   │   └── index.ts
│   ├── videos/                            # Video components
│   │   ├── VideoCard.tsx
│   │   ├── VideoPlayer.tsx
│   │   ├── VideoUploadProgress.tsx
│   │   └── index.ts
│   └── shared/                            # Shared/reusable components
│       ├── layouts/                       # Layout components
│       │   ├── MenuBar.tsx
│       │   ├── ResponsiveContainer.tsx
│       │   ├── Sidebar.tsx
│       │   ├── NavItem.tsx
│       │   ├── PageTitleContext.tsx
│       │   └── index.ts
│       ├── modals/                        # Modal dialogs
│       │   ├── AlertDialog.tsx
│       │   ├── GenericDialog.tsx
│       │   ├── Modal.tsx
│       │   ├── NSFWWarningDialog.tsx
│       │   ├── VisualMediaDialog.tsx
│       │   ├── VisualMediaModalNavigationButton.tsx
│       │   ├── VisualMediaSlider.tsx
│       │   └── index.ts
│       ├── misc/                          # Miscellaneous utilities
│       │   ├── AnalyticsTracker.tsx
│       │   ├── Badge.tsx
│       │   ├── HighlightedMentionsAndHashTags.tsx
│       │   ├── LogoText.tsx
│       │   ├── Providers.tsx
│       │   ├── SemiBold.tsx
│       │   ├── TextAreaMentionItem.tsx
│       │   ├── TextAreaWithMentionsAndHashTags.tsx
│       │   ├── ThemeSwitch.tsx
│       │   ├── ToggleStepper.tsx
│       │   └── index.ts
│       └── ui/                            # UI component library
│           ├── button/                    # Button components
│           │   ├── Button.tsx
│           │   ├── ButtonAnchor.tsx
│           │   ├── ButtonLink.tsx
│           │   ├── ButtonNaked.tsx
│           │   ├── buttonVariants.ts
│           │   └── index.ts
│           ├── date/                      # Date picker components
│           │   ├── Calendar.tsx
│           │   ├── CalendarButton.tsx
│           │   ├── CalendarCell.tsx
│           │   ├── CalendarGrid.tsx
│           │   ├── DateField.tsx
│           │   ├── DateInput.tsx
│           │   ├── DatePicker.tsx
│           │   ├── DateSegment.tsx
│           │   └── index.ts
│           ├── dropdown/                  # Dropdown menu components
│           │   ├── DropdownMenu.tsx
│           │   ├── DropdownMenuButton.tsx
│           │   ├── DropdownMenuItem.tsx
│           │   ├── DropdownMenuSection.tsx
│           │   └── index.ts
│           ├── feedback/                  # Loading/error states
│           │   ├── AllCaughtUp.tsx
│           │   ├── GenericLoading.tsx
│           │   ├── Skeleton.tsx
│           │   ├── SometingWentWrong.tsx
│           │   ├── Toast.tsx
│           │   ├── ToastRegion.tsx
│           │   └── index.ts
│           ├── form/                      # Form input components
│           │   ├── Select.tsx
│           │   ├── TextInput.tsx
│           │   ├── Textarea.tsx
│           │   └── index.ts
│           ├── overlay/                   # Overlays/popovers
│           │   ├── ImageAnalyzingOverlay.tsx
│           │   ├── Popover.tsx
│           │   └── index.ts
│           └── profile/                   # Profile UI elements
│               ├── ProfilePhoto.tsx
│               └── index.ts
│
├── features/                              # Business Logic (Data Layer)
│   ├── activity/                          # Activity & notifications
│   │   ├── hooks/
│   │   │   ├── useActivitiesQuery.ts
│   │   │   ├── useNotificationsQuery.ts
│   │   │   └── useNotificationsReadStatusMutations.ts
│   │   └── README.md
│   ├── ai/                                # AI features
│   │   ├── hooks/
│   │   │   └── useAIPostSuggestions.ts
│   │   └── README.md
│   ├── channels/                          # Video channels
│   │   ├── hooks/
│   │   │   ├── useChannelMutations.ts
│   │   │   ├── useSubscribedChannelsQuery.ts
│   │   │   └── useVideoUpload.ts
│   │   ├── services/
│   │   │   ├── VideoCleanupService.ts
│   │   │   └── index.ts
│   │   └── README.md
│   ├── comments/                          # Comment operations
│   │   ├── hooks/
│   │   │   ├── useCommentLikesMutations.ts
│   │   │   ├── useCommentRepliesMutations.ts
│   │   │   └── useWriteCommentMutations.ts
│   │   └── README.md
│   ├── friends/                           # Friend requests / friendships
│   │   ├── hooks/
│   │   │   └── useFriendsMutations.ts
│   │   └── README.md
│   ├── posts/                             # Post operations
│   │   ├── hooks/
│   │   │   ├── usePostLikesMutations.ts
│   │   │   ├── usePostsSorter.ts
│   │   │   └── useWritePostMutations.ts
│   │   └── README.md
│   └── profile/                           # User profile
│       ├── hooks/
│       │   ├── useSessionUserDataMutation.ts
│       │   ├── useUpdateProfileAndCoverPhoto.ts
│       │   ├── useUpdateProfileAndCoverPhotoClient.ts
│       │   └── useUserQuery.ts
│       └── README.md
│
├── contexts/                              # React Context providers
│   ├── DialogsContext.tsx                 # Global dialogs
│   ├── PostsContext.tsx                   # Posts state
│   └── ThemeContext.tsx                   # Theme switching
│
├── hooks/                                 # Shared hooks (used across features)
│   ├── useAnalyticsTracking.ts            # Analytics events
│   ├── useCreatePostModal.ts              # Post modal control
│   ├── useDialogs.ts                      # Dialog management
│   ├── useErrorNotifier.ts                # Error notifications
│   ├── useSessionUserData.ts              # Current user data
│   └── useToast.ts                        # Toast notifications
│
├── lib/                                   # Utilities & helpers
│   ├── aiPrompts.ts                       # AI prompt templates
│   ├── bunny.ts                           # Bunny CDN integration
│   ├── cn.ts                              # Class name utility
│   ├── crypto/
│   │   └── tokenCrypto.ts                 # Token encryption
│   ├── gauth/
│   │   └── index.ts                       # Google auth
│   ├── getServerUser.ts                   # Server-side user
│   ├── prisma/
│   │   ├── includeToUser.ts
│   │   ├── prisma.ts                      # Prisma client
│   │   ├── searchUser.ts
│   │   └── toGetUser.ts
│   ├── redis/
│   │   └── redisQueue.ts                  # Redis queue
│   ├── storage/
│   │   ├── fileNameToUrl.ts
│   │   └── uploadObject.ts
│   └── client_data_fetching/              # Client-side data fetching
│       ├── getActivities.ts
│       ├── getDiscoverProfiles.ts
│       ├── getNotifications.ts
│       ├── getUser.ts
│       └── getUsers.ts
│
├── svg_components/                        # SVG icon components
│   ├── ChartLine.tsx
│   ├── Close.tsx
│   ├── Comment.tsx
│   ├── Heart.tsx
│   ├── Loading.tsx
│   └── ... (50+ icon components)
│
├── types/                                 # TypeScript types
│   └── definitions.ts                     # Shared type definitions
│
├── auth.config.ts                         # NextAuth configuration
├── auth.ts                                # NextAuth setup
├── instrumentation.ts                     # Monitoring setup
└── middleware.ts                          # Next.js middleware

prisma/                                    # Database
├── schema.prisma                          # Prisma schema
└── migrations/                            # Database migrations

workers/                                   # Background workers
├── importWorker.ts                        # Import processing
├── jobs.ts                                # Job definitions
├── videoWorker.ts                         # Video processing
└── worker.ts                              # Worker setup

public/                                    # Static assets
├── models/                                # AI models
└── uploads/                               # User uploads
```

## Architecture Principles

### 1. Feature-Based Organization

- **Features** (`src/features/`) = Business logic, data fetching, mutations
- **Components** (`src/components/`) = UI presentation, rendering
- Components import hooks from features, never the reverse

### 2. Separation of Concerns

```
User Action → Component → Feature Hook → API Route → Database
     ↓            ↓            ↓            ↓          ↓
   Click     Post.tsx    usePostLikes   /api/posts  Prisma
```

### 3. Import Patterns

```typescript
// ✅ Correct: Component imports from feature
import { usePostLikesMutations } from '@/features/posts';

// ✅ Correct: Component imports other components
import { Button } from '@/components/shared/ui/button';

// ❌ Wrong: Feature imports from component
import { Post } from '@/components/posts'; // Never do this in features/
```

### 4. Barrel Exports

Every folder has an `index.ts` for clean imports:

```typescript
// Instead of:
import { Button } from '@/components/shared/ui/button/Button';

// Use:
import { Button } from '@/components/shared/ui/button';
```

## Key Directories

### `/app` - Next.js App Router

- Route groups for organization: `(auth)`, `(protected)`, `(setup)`
- API routes in `/api`
- Server components by default

### `/components` - UI Layer

- Organized by feature domain
- `shared/` for reusable components
- Each folder has barrel export (`index.ts`)

### `/features` - Business Logic

- Data fetching hooks
- Mutation hooks
- Domain-specific logic
- Each feature has a README.md

### `/lib` - Utilities

- Shared utilities across app
- External service integrations
- Helper functions

### `/hooks` - Shared Hooks

- Used across multiple features
- Global state management helpers
- Reusable custom hooks

## Data Flow

```
┌─────────────┐
│   Page.tsx  │  (Server Component)
└──────┬──────┘
       │
┌──────▼──────┐
│ Component   │  (Client Component)
│ Posts.tsx   │
└──────┬──────┘
       │ import { usePostsQuery }
┌──────▼──────────────┐
│  Feature Hook       │
│  usePostsQuery.ts   │
└──────┬──────────────┘
       │ fetch('/api/posts')
┌──────▼──────┐
│ API Route   │
│ /api/posts  │
└──────┬──────┘
       │ prisma.post.findMany()
┌──────▼──────┐
│  Database   │
│  PostgreSQL │
└─────────────┘
```

## Getting Started

1. **Find a Feature**: Look in `/features/{domain}/README.md`
2. **Find UI Components**: Look in `/components/{domain}/`
3. **Check API Routes**: Look in `/app/api/{domain}/`
4. **Understand Data Flow**: Component → Feature Hook → API → DB

## Development Guidelines

### Adding a New Feature

1. Create folder in `/features/{name}/`
2. Add `hooks/` subfolder
3. Create `README.md` documenting the feature
4. Create barrel export `index.ts`
5. Create UI components in `/components/{name}/`
6. Create API routes in `/app/api/{name}/`

### File Naming

- Components: PascalCase (`PostCard.tsx`)
- Hooks: camelCase with `use` prefix (`usePostLikes.ts`)
- Utilities: camelCase (`formatDate.ts`)
- Types: PascalCase (`UserProfile.ts`)

### Import Rules

- Use absolute imports with `@/` prefix
- Import from barrel exports when available
- Features should never import from components
- Components can import from features (hooks only)

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Database**: PostgreSQL + Prisma
- **State**: React Query (TanStack Query)
- **Auth**: NextAuth.js
- **Storage**: S3/Bunny CDN
- **Queue**: BullMQ + Redis

## Learn More

- See individual feature README files for detailed documentation
- Check `/docs` folder for additional guides
- Review API route files for endpoint documentation
