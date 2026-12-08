# Video tiering: HostBrr (cold) + Cloudflare R2 (hot) + Bunny (failover)

Every video's master file lives on a HostBrr StorageBox. Videos that are getting
watched are copied to Cloudflare R2, where egress is free, and served from there.
When they go quiet, the R2 copy is deleted and they stream from HostBrr again. Bunny
stays on standby in case Cloudflare is unavailable; the app switches to it by itself.

```
 app (Next.js) ── stores media/<name>_720p.mp4 on HostBrr (SFTP) and registers it ──▶ media Worker ──▶ D1
      │
      │  player src = https://media.<media-domain>/media/<name>_720p.mp4   (fileNameToUrl)
      ▼
   browser ──GET──▶ media Worker: 302 to wherever the file lives right now
                      ├─ cold:     https://cold1.<domain>/v/<path>?exp&sig     (HostBrr, serve.php)
                      ├─ hot:      https://media.<media-domain>/v/<id>/<gen>.mp4?exp&sig  (R2 via Worker)
                      └─ failover: https://<zone>.b-cdn.net/v/<path>?token     (Bunny → HostBrr)
   browser ── seconds watched, every player ──▶ app /api/media/views ──▶ POST /api/views/report
                      3 distinct viewers in 7 days, or 1× the file size streamed from HostBrr
                      (capped by real time and per-viewer limits)
                      ─▶ PromoteVideo Workflow: HostBrr ──signed Range GETs──▶ R2 multipart ──▶ hot

 Cloudflare unreachable: the app's health check (3 failures in a row) points new URLs at
 https://<emergency zone>.b-cdn.net/media/<path> (Bunny → HostBrr), and players retry a
 failed video there; back after 10 good checks.
```

| Folder | What it is |
|---|---|
| `media-worker/` | Cloudflare Worker: media router, playback API, R2 delivery, view counting, promotion Workflow, cron jobs. TypeScript, tests in `test/`. |
| `hostbrr/` | `serve.php` signed-URL gate + `.htaccess` for the StorageBox's LiteSpeed web hosting, `smoke-test.sh`, and a Docker test harness. |
| `clients/view-beacon.js` | Browser snippet that reports meaningful views and progress, for other players that use the playback API directly. The Amanah app has its own version for every player (`src/lib/media/mediaWatcher.ts`). |
| `clients/media-fallback.mjs` | Node module for other backends: calls the playback API, signs a Bunny/HostBrr URL itself if Cloudflare is unreachable. The Amanah app fails over through the emergency zone instead (below). |
| `test/` | End-to-end test (`e2e-local.sh`) and the app-side part of it (`app-integration.ts`). |
| `research/` | Simulation used to pick the default thresholds. |

In the Next.js app: `src/lib/media/` (paths and URLs, health check and failover, SFTP
upload, Worker client, player watcher) and the call sites listed under
[Amanah app integration](#amanah-app-integration).

## Lifecycle of a video

| Tier | Served from | Moves on when |
|---|---|---|
| `cold` | HostBrr | 3 distinct viewers with a meaningful view within 7 days, or HostBrr has streamed 1× the file size within 7 days → `promoting` |
| `promoting` | HostBrr | Workflow finishes copying → `hot` (on failure → `cold`, retried with backoff 1 h, 2 h, 4 h … 24 h) |
| `hot` | R2 | Older than 14 days and no meaningful view for 30 days → `demoting` |
| `demoting` | HostBrr | 7 h later (longer than any URL already handed out) the R2 copy is deleted → `cold`. Popular again before that → `hot`. |

A **meaningful view** is 30 seconds of actual playback, or 20% of the video's
duration if that is shorter. Scrolling past a video counts for nothing.

**Distinct viewers.** The app passes a viewer id (the user id, or a hash of the
IP for anonymous viewers); the Worker stores only a keyed hash of it. One person
replaying a video counts once per day. Without a viewer id each playback counts.

**Bandwidth.** While a video streams from HostBrr, watch progress is turned into
an estimate of the bytes served (watched seconds × size ÷ duration). Once that
reaches `promoteBytesFactor` × the file size within the window, the video is
promoted even if few people watched it, because it is costing HostBrr bandwidth.
This is the proposal's preferred `bytes_served >= video_size` rule; set the factor
to 2 for its stricter variant. HostBrr serves the bytes itself, so the Worker
estimates them from watch time instead of counting them.

**Recent uploads** (`recentPromotion`). The committed default is `"upload"` (product
decision of 2 Nov 2026: every new video, whether a user upload or a new YouTube scrape, goes
to R2 by default): a video published in the last 14 days is copied to R2 as soon as it is
registered, and kept there for at least 30 days even if nobody watches it. A recent video
that is still on HostBrr (its copy failed, or it was registered before) gets another chance
on its next play. Registering a library video on its first watch (`?ifAbsent=1`) stays
write-light and starts no copy; the next play does, and the daily warm-up (below) copies new
scrapes without waiting for a viewer. Older videos follow the 3-viewer rule: the 1st and 2nd
viewer stream from HostBrr, the 3rd meaningful viewer triggers the copy, and the 4th onward
get R2. With `"off"`, a recent upload follows that rule too, so uploads nobody watches never
cost R2 storage; a video published in the last 14 days is never demoted while it is still
recent, whatever this setting says. `"view"` copies a recent video at its first meaningful
view, so the people who find a new video early stream it from R2.

**Abuse limits.** Views and watch time come from players, so a client could claim
watching it never did. To keep fake viewers from running up R2 storage:

- a playback session is credited no more than the time since its first report, and
  only real time (not the slack) makes it a meaningful view;
- a viewer (user id, or IP hash for anonymous viewers) is credited no more than twice
  the time since their first report that day (two videos at once), at most
  `viewerDailyWatchSeconds` (6 h), and at most `viewerDailyViews` (300) meaningful
  views a day, each checked and spent in one statement so concurrent reports can't
  share it out twice. Playbacks requested without a viewer id count as one viewer;
- the automatic rules copy at most `dailyPromotionGB` (1000 GB) to R2 per UTC day
  (logged as `promotion_budget_reached`); videos over budget stay on HostBrr until
  the next day. Each promotion reserves its size in one atomic statement, so many
  videos qualifying at once can't overshoot. At most `maxHotGB` (8000 GB, room for the launch warm-up of about 4.5 TB plus the 3-viewer rule) of videos are
  in R2 at once, checked in the same statement that starts a copy (logged as
  `hot_storage_full`), so no number of fake viewers can run R2 storage past it. Manual
  promotions count toward neither;
- the app accepts reports only from its own pages (a cross-site request gets 403, so
  another site can't make its visitors' browsers report) and rate-limits them to 60 a
  minute per user or IP. Anonymous viewers are told apart by the header the reverse
  proxy sets (`MEDIA_CLIENT_IP_HEADER`, `x-real-ip` behind nginx); without it they
  count as one viewer, since a header the client sets could be forged.

Every threshold is in `POLICY` in `media-worker/wrangler.jsonc`.

Each promotion writes to a new R2 key (`v/<id>/<generation>.<ext>`), so a late
delete of an old copy can never remove a newer one. Each R2 copy records which
file it was made from; re-registering a video with a different file demotes it,
and the old copy is never brought back. If R2 fails or a copy is missing, the
Worker redirects that request to Bunny/HostBrr instead of breaking the player,
and a missing copy resets the video to `cold`.

## Amanah app integration

Behind `MEDIA_TIERING_ENABLED` (off by default; see the app's `.env.example`).
With it off, nothing changes. With it on:

| Where | What happens |
|---|---|
| `src/lib/videoProcessor.ts` | Encodes with `+faststart`. Renditions go to HostBrr as `media/<name>_<label>.mp4` over SFTP (`src/lib/media/hostbrrStorage.ts`) and are registered with the Worker (`workers/videoWorker.ts` and `/api/videos/process` both run this pipeline). Thumbnails stay on Bunny. If HostBrr or the Worker fails, that upload falls back to Bunny as before. |
| `src/lib/storage/fileNameToUrl.ts` | `media/...` paths become `<MEDIA_BASE_URL>/media/...`, the same shape as Bunny URLs, so every route that builds sources, the `_720p` → `_480p` rewrites in the players, and post-video sync keep working. `videos/...` (existing Bunny files) are unchanged. While the media Worker is down, they become `<MEDIA_FALLBACK_BASE_URL>/media/...` (see [Failover runbook](#failover-runbook)). The imported YouTube library (`<uuid>/videos/<uuid>/...` on the HostBrr public site, `BUNNY_CDN_BASE`) switches the same way to Bunny pull zone two, `BUNNY_LIBRARY_CDN_BASE`, while that site is unreachable (`src/lib/storage/libraryFallback.ts`, `docs/HOSTBRR_INGESTION_MIGRATION.md`). |
| `TieredMediaWatcher` (root layout) → `src/lib/media/mediaWatcher.ts` | One listener for every `<video>` in the app, so no player needed changes. For media-domain videos it reports the seconds actually played (as `clients/view-beacon.js` measures them) after 2 s, every 10 s for a minute, then every minute and on pause, end or leaving the page, for logged-in and anonymous viewers alike. A video whose media-domain URL fails to load is retried on the emergency zone where it was. |
| `POST /api/media/views` | Takes those reports (only from the app's own pages: `Sec-Fetch-Site: same-origin`, at most 4 KB), allows 60 a minute per user or IP (one atomic Redis counter; without Redis nothing is accepted) and forwards them to `POST /api/views/report` with the user id, or for anonymous viewers a hash of their address from `MEDIA_CLIENT_IP_HEADER` (IPv6 by /64; without that setting they count as one viewer, see `.env.example`). |
| `serverWritePost`, `POST /api/business-pages/[id]/posts` | Post files the client refers to by URL are checked before anything is uploaded (`src/lib/storage/postFileGuards.ts`): no file, and no other rendition of the same upload, may be used by someone else's video, rendition or post (a fresh upload isn't used by anything yet, an edited post's files are the author's own), and a post takes at most 10 tiered files. Nobody can claim another user's video, keep it alive, or have it deleted through their own posts. |
| `deleteObject`, `deletePostWithMedia`, `DELETE /api/videos/[id]` | A deleted post takes the videos made for its media with it (they used to stay listed). Files are deleted only once no video or post uses them: a tiered upload's whole rendition family from the Worker (with the path as a precondition), R2 and HostBrr; on Bunny only a post upload or a video's renditions, never a folder (Bunny deletes those recursively) or another feature's file. Replacing a post's video frees the old one. |
| `/api/videos/upload` | Upload names carry a random part and a bounded length, so rendition URLs can't be guessed and fit a media id; a name that doesn't fit goes to Bunny before anything is uploaded, and a failed tiered upload is removed from HostBrr. |
| `toGetPost.ts`, `/api/videos` | Post-video sync accepts `media/<name>_720p.mp4` as well as `videos/...`. |
| Library (`MEDIA_LIBRARY_TIERING`) | The imported YouTube library stays where the import put it, on the HostBrr public folder, fetched from `files.islamicapps.ai` (the Worker's `library` box, `"public": true`). That hostname is DNS only: `media.islamicapps.ai` is proxied by Cloudflare, whose terms restrict video stored outside Cloudflare going through its CDN, so every video file is fetched from `files.islamicapps.ai` (the app's `VIDEO_FILES_BASE_URL`) and only images use `media.islamicapps.ai`. Its videos (`<creator uuid>/videos/<video uuid>/<stem>.mp4`) become `<MEDIA_BASE_URL>/<same path>`. The Worker redirects an unregistered library path to `files.islamicapps.ai`, reading the database but writing nothing. The first view report of a video the Worker doesn't know (404) registers it (`src/lib/media/libraryRegistration.ts`): id `yt-<video uuid>`, size, duration and publish date from `Video`, `PUT /api/videos/<id>?ifAbsent=1`, then the report is sent again. From then on the 3-viewer rule applies; the R2 copy is fetched from `files.islamicapps.ai`. A Worker URL that fails to load is retried on `VIDEO_FILES_BASE_URL` (the public site when it is unset), then on Bunny pull zone two. |

Rollout:

1. Provision Cloudflare, HostBrr and Bunny (below) and run `hostbrr/smoke-test.sh`.
2. Set the `MEDIA_*` and `HOSTBRR_*` variables in the app and `MEDIA_TIERING_ENABLED=true`.
   New uploads go to HostBrr from then on; existing Bunny videos keep playing from Bunny.
3. Move the existing Bunny library onto HostBrr with `scripts/migrate-videos-to-hostbrr.ts`
   (repository root). For every `videos/<name>` file (each rendition, and the original of
   videos without renditions) it downloads the file from Bunny, uploads it to the vault as
   `media/<name>`, registers it with the video's original publish date (and its duration,
   probed from the file when the database has none), and repoints `VideoTranscode`,
   `Video` and `VisualMedia` in one transaction. It is a dry run unless given `--apply`,
   is safe to re-run, and leaves the Bunny files in place:

   ```sh
   npx tsx scripts/migrate-videos-to-hostbrr.ts             # list what would move
   npx tsx scripts/migrate-videos-to-hostbrr.ts --apply --limit 50   # try a batch first
   npx tsx scripts/migrate-videos-to-hostbrr.ts --apply
   ```

   The imported YouTube library (`<uuid>/videos/<uuid>/...`) needs no migration: deploy the
   Worker with the `library` box and set `MEDIA_LIBRARY_TIERING=true` and
   `NEXT_PUBLIC_MEDIA_LIBRARY_TIERING=true` (a rebuild, the browser needs it). Each library
   video is then registered on its first watch, exactly once:

   - its Worker id is derived from its path, so it has only one;
   - `?ifAbsent=1` is one `INSERT ... ON CONFLICT (id) DO NOTHING`: a second registration,
     concurrent or later, writes nothing and never resets a video's views, tier or R2 copy;
   - a Redis claim per video (`SET NX`, 10 minutes) lets one request at a time try, so a
     video opened by many viewers at once is looked up and registered once. Without Redis,
     nothing is registered (the video keeps streaming from the public site).

   Registering all 860k library videos in advance would write millions of database rows for
   videos nobody watches; this way only watched videos are written.

   Older `videos/` uploads already on the public site can still be put under tiering
   without a download: `scripts/tier-hostbrr-videos/main.ts --kind uploads` hard-links
   the older `videos/` files into the vault as `media/` names, registers them with the
   original publish date, and repoints the database. It never copies a file,
   and is a dry run unless given `--apply` (`--probe` first checks that hard links work
   between the public site and the vault). Run it after the Worker's policy is deployed:

   ```sh
   npx tsx scripts/tier-hostbrr-videos/main.ts --kind uploads                  # list what would be linked
   npx tsx scripts/tier-hostbrr-videos/main.ts --kind uploads --probe          # do hard links work here?
   npx tsx scripts/tier-hostbrr-videos/main.ts --kind uploads --apply --limit 50
   ```

   Library videos already linked by an earlier run of that script (`media/lib-<uuid>.mp4`)
   keep working as they are; don't run it for the library any more.

   The library's catalog is merged with `npm run migrate:hostbrr` (see
   `docs/HOSTBRR_INGESTION_MIGRATION.md`).

## Launch warm-up and daily run

`scripts/warm-r2/main.ts` copies every video published in a window to R2 ahead of time:
once at launch (`--since 6m`, or `3m`) and daily (`--since 14d`) so new YouTube scrapes reach
R2 without waiting for a viewer. It reads the database read-only, registers unregistered
videos with the Worker (library videos with `?ifAbsent=1`), and asks the Worker to promote
cold ones, at most `--concurrency` at a time. It limits itself, because manual promotions
are not limited by the Worker's daily caps. Videos already in R2 are skipped, so re-running
is safe. A dry run reads only the database (no Worker calls, so it can't use up the Worker's
request quota); it counts videos already in R2 as planned too. It needs `DATABASE_URL`, `MEDIA_BASE_URL`, `MEDIA_API_KEY` and `VIDEO_FILES_BASE_URL`
(or `BUNNY_CDN_BASE`) from `.env.local` / `.env`.

```sh
npx tsx scripts/warm-r2/main.ts --since 6m                       # dry run: counts and GB from the database only
npx tsx scripts/warm-r2/main.ts --since 6m --apply --max-gb 1500  # one night's share of the launch copy
npx tsx scripts/warm-r2/main.ts --since 14d --apply               # the daily run
```

`--limit N` and `--max-gb N` stop starting new copies once reached, so the launch warm-up
can be spread over several nights (newest videos first). Results go to
`scripts/.cache/warm-r2/<run>/` (`results.jsonl`, `summary.json`). Ctrl+C stops starting new
work and writes the summary. For the daily run, a cron entry after the YouTube import has
finished (the example assumes the import runs at 02:00):

```cron
30 4 * * *  cd /srv/amanah && npx tsx scripts/warm-r2/main.ts --since 14d --apply >> /var/log/warm-r2.log 2>&1
```

## Setup

### 1. Cloudflare (Workers Paid plan required)

Workflows on the Free plan get 10 ms of CPU and 50 subrequests per step, which is not
enough to copy videos. Workers Paid is $5/month.

Use a **separate domain for media** (e.g. `example-media.net`) added to Cloudflare.
Keep the main site's DNS outside Cloudflare so the failover switch still works
if the Cloudflare account is suspended.

`media-worker/wrangler.jsonc` is the live configuration: `npm run deploy` updates the
production Worker with exactly that file. For a new Cloudflare account, create the
resources and change the five keys that name them (`account_id`,
`d1_databases[0].database_id`, `MEDIA_BASE_URL`, `ALLOWED_ORIGINS`, `HOSTBRR_BOXES`):

```sh
cd media-worker
npm install
npx wrangler login

npx wrangler d1 create media-db                 # put the printed database_id in wrangler.jsonc
npx wrangler r2 bucket create media-hot --location weur   # pick the location nearest most viewers
npx wrangler r2 bucket lifecycle add media-hot abort-stale-uploads --abort-multipart-days 1
npm run db:migrate:remote

# openssl rand -base64 32 for each value
npx wrangler secret put API_KEY               # the app backend sends this (MEDIA_API_KEY in the app)
npx wrangler secret put MEDIA_SIGNING_KEY     # Worker-only
npx wrangler secret put HOSTBRR_SIGNING_KEY   # same value goes into HostBrr media-config.php
npx wrangler secret put BUNNY_TOKEN_KEY       # Bunny pull zone token key (any random value until Bunny exists)
# The Worker serves nothing (500) while a secret is missing or shorter than 32 characters.
```

Secrets are only ever set with `wrangler secret put`, never in `wrangler.jsonc`. The Worker
is served on `media-worker.<subdomain>.workers.dev` (`workers_dev: true`) until the media
domain is set up; then uncomment `routes` with the media hostname and set `workers_dev` to
`false`, because `*.workers.dev` bypasses the media zone's WAF and rate-limiting rules.

Every deploy, from `media-worker/`:

```sh
npx wrangler whoami            # the right account?
npm run db:migrate:remote      # when migrations/ changed
npm run deploy:check           # dry run: review the printed bindings and vars
npm run deploy
```

`npm run dev` uses the live hostnames from `wrangler.jsonc`; for local experiments, generate
a config with test hosts the way `test/e2e-local.sh` does.

### 2. HostBrr StorageBox (needs PHP 8.1+)

**The client's StorageBox (checked October 2026) runs Apache 2 with PHP-FPM 8.4, not
LiteSpeed, and has no `mod_xsendfile`.** `X-LiteSpeed-Location` doesn't work there, so:

- Use `'delivery' => 'php'`, and put the video folder **outside** `public_html` (e.g.
  `~/media-vault-<random>`) as `media_root`. Nothing can then reach it by URL, and
  `HOSTBRR_VAULT_DIR` in the app points at the same folder. Upload only `serve.php` and
  `public_html/.htaccess`; skip `public_html/vault`.
- Each viewer streaming from HostBrr holds a PHP-FPM worker for the whole download, so
  the account's PHP worker limit caps how many people can watch cold videos at once.
  Ask HostBrr for LiteSpeed or `mod_xsendfile` if that becomes a bottleneck.
- Apache there drops PHP's `Content-Length` and sends responses chunked. Range requests
  and `Content-Range` are correct, but check playback on iOS Safari.
- Test the gate through the box's public IP: the domain sites don't answer on `127.0.0.1`.

The steps below are for LiteSpeed; with Apache, apply the differences above.

1. In DirectAdmin, add a domain such as `cold1.example.com` and enable Let's
   Encrypt. Point its DNS straight at HostBrr. It must **not** be proxied by
   Cloudflare: Cloudflare's CDN terms don't allow serving video from an outside
   origin through it.
2. Upload `hostbrr/public_html/*` (including both `.htaccess` files) into the domain's `public_html/`.
3. **Rename `public_html/vault` to a random name**, e.g. `vault-$(openssl rand -hex 16)`.
   The name is a secret: viewers only ever see `/v/<path>` and `/media/<path>` URLs,
   and LiteSpeed Enterprise serves a file that `serve.php` has just handed out
   straight from this folder for about 15 seconds, whatever `.htaccess` says.
   Never link, log or reuse the name.
4. Copy `hostbrr/media-config.example.php` to `media-config.php` **one level
   above** `public_html/`. Set `signing_keys` to the `HOSTBRR_SIGNING_KEY` value
   and `internal_prefix` to `/<your vault folder name>`. `serve.php` refuses to
   serve (500) while a placeholder is left in or a secret is too short. It only
   hands out existing media files (never a folder, which LiteSpeed would answer with
   a redirect naming the vault), for exactly the path in the URL (a client's own
   `p=` can't swap the file a CDN caches under it), never prints PHP errors, and
   refuses `'delivery' => 'litespeed'` on a server that isn't LiteSpeed.
5. Give the app SFTP access to the vault (`HOSTBRR_SFTP_*`, `HOSTBRR_VAULT_DIR`
   in the app's `.env`) and pin the host key with `HOSTBRR_SFTP_HOST_FINGERPRINT`
   (required: without it the app refuses every server and tiering stays off).
   The app only ever writes or deletes plain `media/<file>` names there.
6. Smoke-test from your machine with a video nobody is watching right now:

   ```sh
   BASE_URL=https://cold1.example.com SIGNING_KEY='<HOSTBRR_SIGNING_KEY>' \
   FILE=media/1700000000000-abc_720p.mp4 VAULT=<vault folder name> \
   ORIGIN_SECRET='<bunny_origin_secret>' ROUTED_FILE=media/1700000000000-abc_720p.mp4 \
   hostbrr/smoke-test.sh
   ```

   It checks signed playback (200, 206 ranges, `video/*` content type), that
   unsigned, tampered, expired, `/v/../`, `p=`-swapped, folder and non-media
   requests are refused, that nothing redirects to or lists the vault, and the Bunny
   origin header. Secrets stay in the environment and the vault name is never
   printed. On LiteSpeed Enterprise it prints warnings for the 15-second window
   described in step 3; that is expected.
   If signed playback fails but the refusals pass, LiteSpeed is not doing the
   `X-LiteSpeed-Location` hand-off on this plan. Set `'delivery' => 'php'` in
   `media-config.php` as a stopgap and raise it with HostBrr support.
   In PHP mode every viewer holds a PHP process for the length of the download.

`hostbrr/test/litespeed-docker.sh` runs the same smoke test against a real
LiteSpeed server in Docker (`IMAGE=litespeedtech/openlitespeed:latest` for
OpenLiteSpeed). Run it after changing `serve.php` or either `.htaccess` file.

Beyond 16 TB, add another box and another `HOSTBRR_BOXES` entry. Each video
records which box holds it; the app writes to `MEDIA_HOSTBRR_BOX`.

### 3. Bunny (failover only)

Two pull zones per box, both with origin `https://cold1.example.com` and an Edge
Rule *Set Request Header* `X-Origin-Verify: <random secret>` for all requests (the
same secret as `bunny_origin_secret` in `media-config.php`):

| Zone | Used when | Settings |
|---|---|---|
| **failover** | R2 is failing but the Worker still answers (automatic, or `PUT /api/delivery`). The Worker signs `/v/<path>` URLs for it. | Security → Token Authentication **on**, key = `BUNNY_TOKEN_KEY`. Leave query strings out of the cache key. Put its URL in `bunnyBaseUrl` for the box. |
| **emergency** | Cloudflare itself is down or the account is suspended. The app points its `media/...` URLs at it by itself (`MEDIA_FALLBACK_BASE_URL`). | Token authentication **off** (the app's URLs are unsigned, like today's Bunny URLs). Turn on **Perma-Cache** so active videos are kept in Bunny Storage during a long outage instead of being pulled from HostBrr again. |

## API

Media domain, public:

| Request | What it does |
|---|---|
| `GET /media/<path>` | 302 to the current source of the video stored at `media/<path>`, signed for 6 h; the redirect is cached for 5 minutes. |
| `GET /v/<id>/<gen>.<ext>?exp&sig` | R2 delivery (signed, Range requests). |
| `POST /api/views` | `{"token", "watchedSeconds"}` from `view-beacon.js` (view token from the playback API). |

With `Authorization: Bearer <API_KEY>`:

| Request | What it does |
|---|---|
| `PUT /api/videos/:id` | Register or update a video: `{"box", "path", "sizeBytes", "durationSec", "publishedAt"}` (not in the future). The content type comes from the extension. |
| `GET /api/videos/:id` | Tier, window stats (`viewersInWindow`, `meaningfulViewsInWindow`, `hostbrrBytesInWindow`), last error. |
| `DELETE /api/videos/:id?path=<path>` | Forget it and drop its R2 copy, only if it is registered for that file (409 otherwise): file names that map to the same id can't delete each other. |
| `POST /api/videos/:id/promote`, `/demote` | Copy to R2 now / stop serving from R2. |
| `POST /api/views/report` | `{"path", "viewer", "watchedSeconds"}` from the app server; one session per viewer, video and day, credited within the [abuse limits](#lifecycle-of-a-video). Answers `{"counted"}`, with `"reason": "already counted"` or `"viewer limit"` when it isn't. |
| `GET /api/playback/:id?viewer=` | Signed URL, view token, `meaningfulAfterSeconds`, `progressIntervalSeconds` (60 while streaming from HostBrr, else null). Without a viewer id, all such playbacks count as one viewer. |
| `GET` / `PUT /api/delivery` | Failover mode (`auto`, `bunny`, `hostbrr`) and R2 health. |

## Failover runbook

| Situation | What happens / what to do |
|---|---|
| R2 errors on a request | Automatic: that request is redirected to Bunny (or HostBrr). |
| R2 failing for 3 minutes | Automatic: the health cron marks R2 degraded and hot videos are served from the Bunny failover zone. After 10 healthy minutes in a row, R2 is used again. |
| Planned switch | `PUT /api/delivery {"mode": "bunny"}` (or `"hostbrr"`); `{"mode": "auto"}` to return. |
| Cloudflare itself unreachable or account suspended | Automatic, in the app (so it doesn't depend on the Cloudflare account): each app server checks `<MEDIA_BASE_URL>/healthz` every 30 s; after 3 failed checks in a row the URLs it builds point at the Bunny **emergency** zone (`MEDIA_FALLBACK_BASE_URL`), so `media/...` goes Bunny → HostBrr, and after 10 good checks in a row (5 minutes) back at the media Worker. Players also retry a video whose media-domain URL fails on the emergency zone right away, which covers pages loaded before the switch. Videos still on the old Bunny zones are unaffected. Needs the app and the main domain's DNS outside Cloudflare. Purge the emergency zone after a long outage. |
| Force the emergency zone (drill, or the check passes but videos don't play) | `MEDIA_FAILOVER=on` in the app and restart; `auto` to return. `off` disables the automatic switch. It switches the library failover (pull zone two, `BUNNY_LIBRARY_CDN_BASE`) too. |

Test both Bunny paths regularly: set `"mode": "bunny"` and play a few videos; and
run the app with `MEDIA_FAILOVER=on` for a few minutes (or open a few
`https://<emergency zone>/media/<path>` URLs).

## Development

```sh
cd media-worker
cp .dev.vars.example .dev.vars   # only needed for npm run dev; tests bring their own secrets
npm test          # 86 tests: router, signing, delivery, API, view rules and limits, Workflow, cron, clients
npm run typecheck
npm run dev       # local Worker with local D1/R2/Workflows
```

App side (repository root): `npx tsx --test src/lib/media/__tests__/*.test.ts` (30 tests: paths and
URLs, post-file rules, SFTP guards, Worker client, health check and failover, the player watcher
on a fake DOM, and the report guards).

`test/e2e-local.sh` runs the whole flow on one machine: `serve.php` on LiteSpeed
in Docker as the HostBrr box, the Worker under `wrangler dev` with local D1, R2
and Workflows, and a real MP4 taken from cold to hot (distinct viewers, the
bandwidth rule, a recent upload's third viewer), through the failover modes, a
file replacement, fake watch time and a delete. With `npm ci` in the repository
root it then runs the app's own media code against an SFTP server sharing the
vault (upload, watch-time reports, automatic failover to a stand-in emergency zone
that pulls from the LiteSpeed box, delete), then the library migration and the
post-file ownership and delete guards against a Postgres with the app's schema (needs
Docker, ffmpeg and jq; `IMAGE=litespeedtech/openlitespeed:latest` for OpenLiteSpeed).

`test/live-large-file.sh` checks a real multi-part copy (HostBrr to R2, 200 MB by default, so
four parts) against the deployed Worker and the real HostBrr box. Run it from the repository
root after `npm ci`: `services/media-tiering/test/live-large-file.sh` (see its header for
the settings). In another terminal, `npx wrangler tail media-worker --format pretty` shows
`copied_without_range` when Range was lost on the way and the whole-file path was used.

To try it against the real PHP gate, run `hostbrr/dev-router.php` with
`php -S 127.0.0.1:8081` and a `media-config.php` that has `'delivery' => 'php'`,
then point `HOSTBRR_BOXES.box1.baseUrl` at it.

## Known limits

- **MP4 only, one file per rendition.** HLS would need promotion to copy a folder of segments.
- **No edge caching for big files.** R2 is read on every request. Egress is
  free and reads cost $0.36 per million; Cloudflare doesn't cache files over
  512 MB on non-Enterprise plans anyway.
- **Each view report is a few D1 writes.** That is fine into the hundreds of
  reports per second; past that, batch them through a Queue.
- **Watch time is reported by players.** It is capped by real elapsed time and
  per-viewer limits, and the daily promotion budget bounds what any number of fake
  viewers can cost, but someone with many accounts or IP addresses can still move
  some videos to R2 that nobody really watches. Anonymous viewers are told apart by
  IP, so people behind one address count as one viewer.
- **Bandwidth is estimated** from watch time; browsers buffer ahead, so HostBrr
  serves somewhat more than the estimate.
- **Playback URLs can be shared until they expire** (6 hours). They are not tied
  to an IP, so they keep working when a phone switches networks.
- **On OpenLiteSpeed, HostBrr responses can't carry `nosniff`** (it ignores `Header`
  lines in `.htaccess`); the content type is still set from the extension.
- **LiteSpeed Enterprise sometimes answers 412 for a file written less than a second
  ago.** A brand-new upload's first copy attempt can hit that; the copy step retries
  (30 s later) and succeeds.
