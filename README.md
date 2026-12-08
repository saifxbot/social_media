# Amanah 🕌

**Your one-stop social world for the Islamic community.**

A responsive, accessible, and AI-powered social media platform combining the best of YouTube and Facebook — built specifically for the Muslim ummah.

---

## Features ✨

### Core Social Media Features

- **User Authentication** – Secure login via Email or OAuth 2.0 (GitHub, Google, Facebook) with persistent sessions using NextAuth
- **User Profiles** – Public profiles with avatar, bio, posts, and videos with simple editing interface
- **Text Posts & Images** – Create, edit, and delete posts with optional image attachments stored in Bunny CDN
- **Video Uploads** – YouTube-like video sharing with multi-quality transcoding (720p/480p), thumbnail extraction, and optimized streaming
- **Comments & Likes** – Full engagement system across posts and videos
- **Follow System** – Follow/unfollow users to build your personalized feed
- **Personalized Feed** – Content from followed accounts in reverse chronological order with posts and video previews
- **Hashtags & Mentions** – Tag topics and @ mention other users in posts, comments, and replies
- **Activity & Notifications** – Activity logging and real-time notifications
- **Media Gallery** – Browse user's uploaded photos and videos with full-page slider
- **Dark & Light Themes** – Beautiful theming for comfortable viewing
- **Fully Responsive** – Optimized for mobile, tablet, and desktop
- **Accessible Components** – Built with accessibility-first approach

### AI-Enabled Posting Assistance 🤖

#### AI Text Suggestions for Posts

When composing posts, users receive intelligent suggestions:

- Grammar fixes
- Tone adjustments
- Viral hook suggestions
- Hashtag recommendations
- Short-form or long-form variations

_Powered by lightweight calls to local LLM API / Grok / OpenAI_

#### AI Post Rewriting Options

Transform your content with one click:

- "Make it funnier"
- "Make it professional"
- "Make it emotional"
- "Make it concise"
- "Optimize for engagement"

#### AI Image Caption Generator

When uploading images, AI can:

- Suggest engaging captions
- Recommend alt-text for accessibility
- Provide hashtags to improve reach

#### AI Video Title & Description Helper

For uploaded videos, AI can:

- Generate title ideas
- Recommend tags and descriptions

---

#### Testing uploads

set following params to enable uploads on main feed page. currently its disabled because only specific creators can upload. This parameters will help you test features related to videos.
enable_media_upload=true

## Tech Stack 🛠️

| Category             | Technologies                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Language**         | [TypeScript](https://www.typescriptlang.org/)                                                                                   |
| **Frontend**         | [React](https://react.dev/), [Next.js](https://nextjs.org/), [Tailwind CSS](https://tailwindcss.com/)                           |
| **Authentication**   | [NextAuth.js](https://next-auth.js.org/)                                                                                        |
| **State & Data**     | [React Query](https://tanstack.com/query/latest/docs/react/overview), [React Hook Form](https://react-hook-form.com/)           |
| **UI/Accessibility** | [React Aria](https://react-spectrum.adobe.com/react-aria/getting-started.html), [Framer Motion](https://www.framer.com/motion/) |
| **Validation**       | [Zod](https://zod.dev/)                                                                                                         |
| **Database**         | [Prisma](https://www.prisma.io/), PostgreSQL                                                                                    |
| **CDN & Storage**    | [Bunny.net](https://bunny.net/)                                                                                                 |
| **Email Service**    | [AWS SES](https://aws.amazon.com/ses/)                                                                                          |
| **Video Processing** | FFmpeg (multi-quality transcoding)                                                                                              |
| **AI Integration**   | OpenAI / Grok / Local LLM APIs                                                                                                  |
| **Vector Database**  | [Qdrant](https://qdrant.tech/) (for semantic search)                                                                            |
| **Job Queues**       | [BullMQ](https://bullmq.io/), Redis                                                                                             |
| **Embeddings**       | [@xenova/transformers](https://huggingface.co/docs/transformers.js/) (local inference)                                          |

---

## Architecture Overview 🏗️

### Video Pipeline

```
Upload → FFmpeg Transcoding (720p/480p) → Thumbnail Extraction → Streaming Optimization
```

### Development Codes Reference

| Code                | Description                            |
| ------------------- | -------------------------------------- |
| `FFM-Prototype`     | Initial FFmpeg transcoding setup       |
| `UPL-Design`        | Upload architecture planning           |
| `UPL-API`           | Upload endpoint implementation         |
| `VID-Meta`          | Store video metadata (DB)              |
| `FFM-720p/480p`     | Multi-quality transcoding              |
| `THUMB`             | Thumbnail extraction                   |
| `STRM-Base`         | Basic streaming setup                  |
| `STRM-Opt`          | Streaming optimization, range requests |
| `RetryLogic`        | Handling failed transcodes             |
| `FE-Layout`         | UI skeleton and global layout          |
| `Routing`           | Page routes setup                      |
| `AuthUI`            | Login/register UI                      |
| `FE-Feed`           | Social feed UI                         |
| `FE-Composer`       | Post creation UI                       |
| `AI-TXT`            | AI text suggestion integration         |
| `AI-IMG`            | AI caption generation for images       |
| `FE-VideoPage`      | Video viewer page                      |
| `FE-VideoGrid`      | Video listing page                     |
| `AI-VID`            | AI title/description generator         |
| `FE-Polish`         | UI refinement                          |
| `Mobile-UI`         | Mobile responsiveness                  |
| `ErrorStates`       | Graceful error messaging               |
| `AI-Wrapper`        | Backend AI API wrapper                 |
| `FollowSys`         | Follow system integration              |
| `Video-Integration` | Linking video APIs to UI               |
| `BugFixes`          | QA-driven fixes                        |
| `AI-UX`             | Improving AI interaction flow          |
| `INFRA-Setup`       | Servers, DB, Bunny CDN, CI/CD          |
| `QA1/QA2`           | Test cycles                            |
| `Monitoring`        | Logs, alerts, performance              |
| `Deploy-Prod`       | Production deployment                  |
| `Regression-QA`     | Full system testing                    |

---

## About This Project

Amanah is a social media platform designed for the Islamic community, combining the video-sharing capabilities of YouTube with the social networking features of Facebook.

### Next.js Features Utilized

- Routing with App Router
- Static and dynamic rendering
- Server and client components
- Nested layouts
- Route handlers
- Middleware
- Font optimizations
- Dynamic metadata

### Why React Query?

Due to the highly dynamic nature of social media apps, most data fetching and mutations are done client-side using React Query. It simplifies:

- Bidirectional infinite scrolling
- Optimistic updates
- Client-side data caching
- Loading states management

### Accessibility

UI components are built with React Aria's accessibility hooks, ensuring accessibility across different platforms and assistive technologies.

---

## Getting Started 🚀

### Prerequisites

- **Node.js 18+**
- **PostgreSQL database**
- **Docker/Podman** (for Redis and Qdrant)

### Setup Instructions

#### 1. Clone & Install Dependencies

```bash
git clone <repository-url>
cd amanah
npm install
```

#### 2. Database Setup

Set up PostgreSQL and copy the connection URL to `.env`:

```env
DATABASE_URL="postgresql://username:password@localhost:5432/amanah_db"
```

#### 3. Environment Configuration

Copy `.env.local.example` to `.env.local` and fill in:

```env
# OAuth providers (GitHub, Google, Facebook)
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
# ... other OAuth credentials

# OpenRouter API for AI features
OPENROUTER_API_KEY=your_openrouter_api_key
```

#### 4. Infrastructure Services

Just use docker compose to start/stop/restart all services like redis and Qdrant(vector search)

```bash
# Using Docker
docker compose -f infra/docker-compose.app.yml up -d

```

````

##### Add service URLs to `.env`:

```env
REDIS_QUEUE_URL="redis://localhost:6380"
QDRANT_URL="http://localhost:6333"
````

#### 5. Database Migration & Seeding

```bash
npm run prisma:deploy  # Run migrations
npm run prisma:seed    # Seed with initial data
```

#### 6. Start Services

##### Terminal 1 - Background Worker (for AI processing):

```bash
npx tsx workers/worker.ts
```

##### Terminal 2 - Next.js Application:

```bash
npm run dev  # Development (port 3002)
# or
npm run build && npm run start  # Production
```

##### Terminal 3 - (optional) Import Worker (for bulk video imports):

After importing videos the import worker must be ran.

```bash
npx tsx workers/importWorker.ts
```

#### 7. Verify Setup

- **App**: http://localhost:3002
- **Qdrant Dashboard**: http://localhost:6333/dashboard
- **Redis**: `redis-cli -p 6380 ping` should return `PONG`

### Production Deployment (EC2)

For production deployment on EC2, follow the same setup steps above, then:

```bash
npm run pm2  # Build and start with PM2 process manager
```

> **Note:** Modify the port in the `pm2` script based on your server configuration.

---

## Scripts 📜

```bash
npm run dev          # Start development server on port 3002
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run ESLint
npm run prisma:deploy # Deploy database migrations
npm run prisma:seed   # Reset and seed database
npm run pm2          # Build and start with PM2
```

09-June-2026:
Migrations are reset because there was lot of conflicts also we have database reset to refresh old stale data.

---

## RateLimit

To activiate Rate limiting for actions you have add rule into database

```
INSERT INTO "RateLimitRule" ("action", "limit", "windowSec")
VALUES ('REPORT', 10, 60);
```

This will limit reports to 10 per minute.
other supported actions are COMMENT, POST, VIDEO_UPLOAD, API

## Channel Stats Cron job - old

Following is the command to fill up channel stats
Provide date as argument. run each day with date as argument.

```
node scripts/aggregate-video-analytics.mjs 2026-01-11
```

Extensive analytics have been moved to

## DataAnalytics Setup

See [README-DataAnalytics.md](./infra/README-DataAnalytics.md)

## Checking logs on server

```bash
sudo pm2 ls #list node process manged via pm2
sudo grep "your search string here" /root/.pm2/logs/amanah-dev-out.log #Searching something in logs on server
sudo docker exec -it kafka kafka-topics --bootstrap-server localhost:9092 --describe --topic events #running some command on the docker over server.
```

## License 📄

See [LICENSE](./LICENSE) for details.

---

> **Note:** This project is a work in progress. It will be continuously updated with new features and improvements to serve the Islamic community better. 🌙
