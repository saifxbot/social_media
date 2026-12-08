# HostBrr ingestion → Amanah migration

Runbook for `scripts/hostbrr-migration/` (`npm run migrate:hostbrr`). It merges the
HostBrr-scraped YouTube catalog (the `yt_ingestion_<date>` database) into the Amanah database.
It replaces the old Bunny dump importer (`scripts/import-yt-ingestion.mjs`), which downloaded
`pg_dump` backups from Bunny Zone Two and pointed videos at the Bunny library pull zone.

## How the data fits together

| Source (`yt_ingestion_20261015`, read-only) | Amanah (`DATABASE_URL`) | Matched by |
|---|---|---|
| `creators` | `User` (one per creator) | `User.importSourceId = creators.id`; legacy `yt_<channel>@imported.amanah.local` email |
| `channels` (one per creator) | `Channel` | `Channel.importSourceId = channels.id`, else the creator user's own channel (relinked) |
| `active_videos` ⨝ `assets` (STORED) | `Video` + `VideoStats` (+ `Post`/`VisualMedia`) | `Video.sourceFileId` (YouTube id, `source = YOUTUBE`), else `Video.originalFile = storage_path` |
| `playlists` + `playlist_videos` | `Playlist` + `PlaylistItem` | `Playlist.importSourceId = playlists.id`, else owner + title when unique on both sides |

- **Videos come only from `active_videos`** (the source's view of `videos` minus `skipped_videos`).
  `skipped_videos` and the raw `videos` table are never read for migration. Active videos with no
  STORED asset have no file to play and are counted, not migrated.
- **Channel and playlist ids changed.** The source was rebuilt from a storage inventory
  (`storage_recovery_import`), which regenerated channel and playlist UUIDs. Channels imported
  earlier are relinked to the new id through their owner (each creator has exactly one channel).
  The playlists imported earlier do not exist in the new source at all; they are left untouched.
- **Creator and video ids did not change**, and every video already in Amanah stores exactly the
  source `storage_path`.

## Storage paths: HostBrr and R2

The scraped library lives on the HostBrr box's public site under the same relative paths the
source records, `<creator uuid>/videos/<video uuid>/source.mp4`. The app turns a stored path into
a URL with `fileNameToUrl`: these paths resolve to `BUNNY_CDN_BASE/<path>`, and `BUNNY_CDN_BASE`
is the HostBrr public site (`https://media.islamicapps.ai`). So **the correct stored value is the
plain `storage_path`**, which is what the migration writes. Paths are not rewritten.

Video files are the exception to the host: `media.islamicapps.ai` is proxied by Cloudflare, whose
terms restrict video stored outside Cloudflare going through its CDN. With `VIDEO_FILES_BASE_URL`
set (`https://files.islamicapps.ai`, a DNS-only name for the same folder), `fileNameToUrl` builds
video URLs on it and leaves images on `BUNNY_CDN_BASE`; the media Worker's `library` box fetches
from it too. Stored values do not change.

- `BUNNY_LIBRARY_CDN_BASE` (Bunny pull zone two) is only the Cloudflare-down failover for these
  paths, never their normal route; see [Bunny failover](#bunny-failover).
- The `paths` step only changes a video whose path differs from the source: an absolute Bunny
  URL of the same key is normalized to the relative key, and a different key is applied only if
  the app can fetch it. `Video.originalFile`, `Video.videoFileName`, the feed post's
  `VisualMedia.fileName` and `sourceMetadata.storagePath` change together. A Bunny thumbnail URL is
  rewritten only if the same path is served by HostBrr. YouTube thumbnails (`i.ytimg.com`) are
  left as they are.
- Cloudflare R2 tiering (`services/media-tiering`) applies to flat `media/<name>.mp4` files in the
  private vault. Library videos start out on the public site and are not tiered until
  `scripts/tier-hostbrr-videos` links them into the vault; see [Tiering the library](#tiering-the-library).
  App uploads still on Bunny (`videos/...`) are copied to HostBrr by
  `scripts/migrate-videos-to-hostbrr.ts`, which stays the tool for files that exist only on Bunny.

## Tiering the library

> **Superseded for the library by first-watch registration** (`MEDIA_LIBRARY_TIERING`, see
> `services/media-tiering/README.md`): library videos stay at their public-site paths, go through
> the media Worker, and are registered the first time someone watches them, so no bulk run is
> needed. Registering all 860k videos in advance exceeded the Cloudflare free plan's 100,000
> database writes a day. Library videos already linked by a run of the script below
> (`media/lib-<uuid>.mp4`) keep working; the script remains for `--kind uploads`.

`scripts/tier-hostbrr-videos/main.ts` puts library videos (and, with `--kind uploads`, older
`videos/<name>` uploads that are already on the public site) under the hot/cold rules without
copying a byte.

- **What it does.** For each file it makes a **hard link** on the box (the SFTP
  `hardlink@openssh.com` extension) from the public site into the vault, registers the vault name
  with the media Worker, and repoints the database rows to it. A library file
  `<creator>/videos/<video>/source.mp4` becomes `media/lib-<video>.mp4` (another stem becomes
  `media/lib-<video>-<stem>.mp4`). Uploads keep their name: `videos/<name>` becomes `media/<name>`.
  If the server refuses to hard-link, the run stops; it never copies.
- **The public file stays.** It is a second name for the same data, so the old URL keeps working
  and costs no extra disk space.
- **3-view rule.** Registered videos are served from HostBrr and copied to R2 by the same rules as
  every other video (3 meaningful viewers, or the bandwidth rule); new ones (published in the last
  14 days) are copied at registration (`recentPromotion: "upload"`, see
  `services/media-tiering/README.md`). This script does not need any particular `recentPromotion`
  value; an earlier version of the bulk run needed `"off"` so that it would not copy everything it
  registered, which no longer applies.
  The registration carries the original publish date (`Video.createdAt`, which the migration set
  from the YouTube publish date) and `Video.duration`; a video without a duration cannot use the
  bandwidth rule, and the summary counts those.
- **Re-running the migration is safe.** `npm run migrate:hostbrr` recognizes a vault name as the
  right path for its library file and leaves it alone, and `verify` accepts it.

Runbook (needs `DATABASE_URL`, the `HOSTBRR_*` settings including `HOSTBRR_PUBLIC_DIR`, and for
`--apply` also `MEDIA_BASE_URL` and `MEDIA_API_KEY`):

```sh
# Superseded for the library (see the note above); kept for reference and for --kind uploads.
npx tsx scripts/tier-hostbrr-videos/main.ts --kind library                     # 1. dry run: read-only, lists every file and its state
npx tsx scripts/tier-hostbrr-videos/main.ts --kind library --probe             # 2. one throwaway link: do hard links work between the folders?
npx tsx scripts/tier-hostbrr-videos/main.ts --kind library --apply --limit 50  # 3. a first batch
#    4. play a few of them, then
npm run migrate:hostbrr:verify                                                 # 5. counts, paths and playback
npx tsx scripts/tier-hostbrr-videos/main.ts --kind library --apply             # 6. the rest (resumable; --after-id skips past a run's last id)
```

Each run writes `results.jsonl` and `summary.json` to `scripts/.cache/tier-hostbrr-videos/<run>/`
and exits non-zero if anything failed or the server refused to link. A file missing from the public
site, or whose vault name already exists with a different size, fails only its own video. The
order is link, register, database, so a crash leaves only an unreferenced link or registration
that stays cold, and a re-run finishes it.

Things to know before the full run:

- **Hard links need one filesystem.** The vault and the public site folder must be on the same
  filesystem, and the account must be allowed to link the files (`fs.protected_hardlinks` can
  refuse files written by another user). `--probe` settles both. Ask HostBrr whether their backups
  count a hard-linked file twice.
- **Failover changes.** A tiered library video is served through the media Worker, so it no longer
  fails over through Bunny pull zone two; it fails over through `MEDIA_FALLBACK_BASE_URL` like any
  tiered upload. `verify` leaves `media/` paths out of the pull zone two check.
- **Cold traffic hits PHP.** Cold videos are served by the vault gate (`services/media-tiering/hostbrr/public_html/serve.php`)
  instead of the static public site, and each concurrent cold viewer holds a PHP worker. Roll out
  with `--limit` in stages and watch the box.
- **Deleting.** Deleting a tiered video (its post, the account, or `DELETE /api/videos/<id>`) removes
  the vault name, the registration and the R2 copy, never the public file, which stays reachable at
  its old URL. Library files were never deleted before either.

Rollback. The old path is kept in `Video.sourceMetadata.hostbrrPublicPath`. Run in this order, in one
transaction:

```sql
UPDATE "VideoTranscode" t SET "filePath" = v."sourceMetadata"->>'hostbrrPublicPath'
  FROM "Video" v WHERE t."videoId" = v.id AND t."filePath" = v."originalFile"
   AND v."originalFile" LIKE 'media/lib-%' AND v."sourceMetadata" ? 'hostbrrPublicPath';
UPDATE "VisualMedia" m SET "fileName" = v."sourceMetadata"->>'hostbrrPublicPath'
  FROM "Video" v WHERE m."fileName" = v."originalFile" AND m.type = 'VIDEO'
   AND v."originalFile" LIKE 'media/lib-%' AND v."sourceMetadata" ? 'hostbrrPublicPath';
UPDATE "Video" SET
  "videoFileName" = CASE WHEN "videoFileName" = "originalFile" THEN "sourceMetadata"->>'hostbrrPublicPath' ELSE "videoFileName" END,
  "originalFile"  = "sourceMetadata"->>'hostbrrPublicPath',
  "sourceMetadata" = ("sourceMetadata" - 'hostbrrPublicPath') || jsonb_build_object('storagePath', "sourceMetadata"->>'hostbrrPublicPath')
WHERE "originalFile" LIKE 'media/lib-%' AND "sourceMetadata" ? 'hostbrrPublicPath';
```

For `--kind uploads`, reverse `media/` to `videos/` for the files listed in that run's
`results.jsonl`. The vault links and
registrations can stay: unwatched ones never use R2, and hot ones are demoted after 30 idle days.
To remove them, use `deleteTieredMedia`, which deletes only the vault name and the R2 copy.

## Bunny failover

The storage plan keeps Bunny out of the normal delivery path. HostBrr holds the masters and
Cloudflare serves hot videos. A Bunny pull zone with HostBrr as its origin stays on standby and
only takes traffic when Cloudflare is down or the account is suspended. Because the migration
stores **relative paths only**, switching provider never touches the database: only the base of
the URL the app builds changes. **Pull zone two** is the library's failover; pull zone one is not
used.

| Files | Normal | Cloudflare unreachable | Setting |
|---|---|---|---|
| Imported library (`<uuid>/videos/<uuid>/source.mp4`) | `BUNNY_CDN_BASE` (HostBrr public site, behind Cloudflare) | Bunny pull zone two → HostBrr | `BUNNY_LIBRARY_CDN_BASE` |
| Tiered uploads (`media/...`) | media Worker → HostBrr / R2 | Bunny emergency zone → HostBrr vault | `MEDIA_FALLBACK_BASE_URL` |
| Other public files (thumbnails, images, untiered uploads) | `BUNNY_CDN_BASE` | no failover | — |

`BUNNY_LIBRARY_CDN_BASE` used to be the **normal** route for library paths (the old dump lived on
Bunny zone two). It is now only the failover: library paths always resolve to `BUNNY_CDN_BASE`
while Cloudflare is up, whatever this variable says.

How the switch works (`src/lib/storage/libraryFallback.ts`, same design as the tiered failover):

- Each app server checks `BUNNY_CDN_BASE/` every 30 s from inside the app, so the check doesn't
  depend on Cloudflare. Any answer below 500 counts as up; Cloudflare's own failures (520–530,
  timeouts, no connection) count as down. After 3 failed checks in a row, new library URLs use
  pull zone two. After 10 good checks in a row (5 minutes), they move back.
- Players retry a library video that fails to load on pull zone two and resume where they were.
  This covers pages loaded before the switch.
- `MEDIA_FAILOVER=on` forces the failover (for drills), `off` disables it, and `auto` (the
  default) follows the health check. One setting covers both failovers.

**Setup.** Pull zone two (`amanahpullzonetwo.b-cdn.net`) currently answers every request with
Bunny's "Domain suspended or not configured" page (checked 17 Oct 2026), so it cannot fail over
yet. Pre-flight and verification print a `WARN` until it serves the library:

1. In Bunny, re-enable pull zone two and set its **origin to the HostBrr public site reached
   directly, not through Cloudflare**: origin `https://<HostBrr box IP>` with the host header
   `media.islamicapps.ai` (the box serves that name with a valid certificate), or a separate
   DNS-only hostname for the box. Pointing it at Bunny storage zone two would only cover what is
   still stored there, and the plan keeps no second copy in Bunny. Turn on Perma-Cache so a long
   outage doesn't pull every video from HostBrr again. Leave token authentication off (the app's
   URLs are unsigned).
2. Set `BUNNY_LIBRARY_CDN_BASE` and `NEXT_PUBLIC_BUNNY_LIBRARY_CDN_BASE` to
   `https://amanahpullzonetwo.b-cdn.net` and restart the app. Set `MEDIA_FALLBACK_BASE_URL` for
   tiered videos too (README in `services/media-tiering`). It is empty today.
3. Check it: `npm run migrate:hostbrr:verify` fetches sample library files through pull zone two.
   Then run a drill: `MEDIA_FAILOVER=on`, play a few imported videos, then set it back to `auto`.

**Cloudflare account dependency.** `islamicapps.ai` uses Cloudflare nameservers and
`media.islamicapps.ai` is proxied by Cloudflare. If the account is suspended, that DNS cannot be
changed. The app-side switch above still works because pull zone two has its own `b-cdn.net`
hostname, but the site the app runs on must also resolve without that account. The plan
recommends DNS, or at least an emergency media hostname, that can be controlled independently of
Cloudflare. Note also that `services/media-tiering/README.md` says video served from an outside
origin should not be proxied through Cloudflare's CDN (CDN terms). That is why video files use the DNS-only `files.islamicapps.ai`
(`VIDEO_FILES_BASE_URL`) instead of the proxied `media.islamicapps.ai`; only images stay on the
latter.

## What gets written and what never changes

- Nothing is deleted. Unrelated rows are not read or written.
- **Users**: missing creators are inserted (`<slug>@amanah.com` placeholder email when the
  creator has none, same as earlier imports). Existing users are never modified, except that a
  legacy email match gets its `importSourceId` filled in.
- **Channels**: missing ones are inserted with a unique handle from the YouTube `@handle`. For
  existing ones only `name`, and `about` while it still holds the YouTube link, follow the source.
- **Videos**: new ones are inserted with stats and the channel's usual category. For existing
  ones, the source carries no descriptions or categories, so those are never touched. Each video
  stores a snapshot of the source values in `sourceMetadata.hostbrrSync`. On later runs a field
  changes only if the source changed it since that snapshot *and* Amanah still has the old value,
  so edits made in Amanah are kept. Rows imported before snapshots existed get their snapshot on
  the first run (reported as `baselined`) and only have empty fields filled. Stats keep Amanah's
  own likes and views: the upstream growth is added, never subtracted. Uploader and channel
  mismatches are reported, not changed.
- **Posts**: Feed and a channel's Videos tab read `Post`/`VisualMedia` only, so each imported
  video without a post gets one, or is linked to an existing post for the same file. Pass
  `--skip-posts` to leave this out.
- **Playlists**: new ones are created if at least one of their videos is in Amanah. Items are
  added or repointed by position, never removed.

Each batch is one transaction. If a batch fails it is rolled back and retried row by row, so one
bad record is logged and skipped without blocking the rest. An advisory lock stops two runs from
writing at once, and the source connection is read-only at the server.

## Prerequisites

1. Both databases are reachable. `DATABASE_URL` (`.env`) is the target. The source is
   `HOSTBRR_INGESTION_DATABASE_URL`, or the same server with database `yt_ingestion_20261015`
   (`--source-db <name>` for another dump).
2. The target schema is current: `npx prisma migrate deploy` (needs `User/Channel/Playlist.importSourceId`).
3. `BUNNY_CDN_BASE` points at the HostBrr public site. For Cloudflare-down coverage,
   `BUNNY_LIBRARY_CDN_BASE` is pull zone two ([Bunny failover](#bunny-failover)). The migration
   runs without it but warns.
4. **Back up the target first**: `pg_dump -Fc "$DATABASE_URL" -f amanah-before-hostbrr.dump`.

## Running it

```sh
# 1. Dry run: pre-flight checks, record counts, and what --apply would do. Writes nothing (the
#    target session is read-only).
npm run migrate:hostbrr

# 2. Try one creator end to end (source creators.id or YouTube channel id).
npm run migrate:hostbrr -- --apply --creator UCxxxxxxxxxxxxxxxxxxxxxx

# 3. Full run. Re-runnable: a second run reports everything as skipped.
npm run migrate:hostbrr:apply

# Verification only (counts + integrity + playback), any time.
npm run migrate:hostbrr:verify
```

Other options: `--steps users,channels,videos,paths,posts,playlists` (any subset; steps run
without `users`/`channels` use the links already in Amanah), `--batch-size <n>` (default 1000),
`--playback-sample <n>` (default 50; 0 turns the HTTP checks off).

A full first run against the October 2026 data took 20 minutes on a local Postgres (about 10 for videos, most of the rest for posts). Later runs only compare and skip.

## Logs and verification

Every run writes `scripts/.cache/hostbrr-migration/<timestamp>-<dry-run|apply>/` (git-ignored):

- `report.json`: per-entity `inserted / updated / linked / baselined / skipped / failed`, plus
  informational counts (for example `notMigratedNoStoredFile`, `title-edited-in-amanah`,
  `uploaderDiffersKept`), record counts before and after for both databases, pre-flight results
  and verification results.
- `failures.jsonl`: one line per failed record, with its ids and the error.
- `path-updates.jsonl`: every path change, applied or refused, reported separately from the
  video updates.

Pre-flight runs before anything is written. `--apply` aborts if it fails:

- Library paths resolve to the HostBrr public site (`BUNNY_CDN_BASE`).
- A random sample of source files can be fetched through the app's own URLs (`fileNameToUrl`,
  HTTP range request, `video/*` response).
- Bunny failover readiness (warning only): `BUNNY_LIBRARY_CDN_BASE` (pull zone two) is set and
  serves the same library files.

After `--apply` (and with `--verify-only`), the migration checks:

- every source creator and channel has its Amanah row;
- every active video with a stored file is in Amanah exactly once, at its HostBrr path, with
  stats and a post that shows the file;
- source playlists present (playlists without any migrated video are reported, not failed);
- a random sample of migrated videos plays through the app's URLs.

The exit code is non-zero if any record failed or any check failed.

## Troubleshooting

- **`Another migration run holds the lock`**: a run is still going (or its connection is still
  open). Wait for it, or end that session in Postgres.
- **Pre-flight playback failures**: check the HostBrr public site is up and that `BUNNY_CDN_BASE`
  is its URL. Try one of the printed URLs with `curl -r 0-1023 -I <url>`.
- **`creator has no Amanah user`**: the users step failed for that creator. See
  `failures.jsonl`, fix it, and re-run. Everything else is skipped on the second pass.
- **`owner has N unlinked channels`**: an imported creator owns several channels and none has the
  source name. Link the right one by setting its `importSourceId` to the source channel id, then
  re-run.
