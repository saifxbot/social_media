#!/usr/bin/env bash
# End-to-end test on one machine, with real HTTP between real components:
#   - HostBrr box: serve.php + .htaccess on LiteSpeed in Docker (hostbrr/test/litespeed-docker.sh)
#   - media Worker: `wrangler dev` with local D1, R2 and Workflows, pointed at that box
# A real MP4 goes cold -> hot (3 distinct viewers, one viewer streaming the whole file, or
# a recent upload's third viewer) -> failover modes -> file replacement -> delete, checking
# bytes end to end, and fake watch time is capped by real time.
#
#   services/media-tiering/test/e2e-local.sh
#   IMAGE=litespeedtech/openlitespeed:latest services/media-tiering/test/e2e-local.sh
#
# Needs Docker, ffmpeg, jq, curl, openssl and `npm ci` in media-worker/. With `npm ci` in the
# repository root as well, it also runs the app's own media code (test/app-integration.ts)
# against an SFTP server (atmoz/sftp) that shares the vault with the LiteSpeed gate.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(dirname "$here")
worker_dir="$root/media-worker"
GATE_PORT=${GATE_PORT:-18180}
WORKER_PORT=${WORKER_PORT:-18787}
GATE="http://127.0.0.1:$GATE_PORT"
WORKER="http://127.0.0.1:$WORKER_PORT"
BUNNY_BASE="https://e2e-failover.b-cdn.net"
FILE="2026/10/smoke-test.mp4" # where litespeed-docker.sh puts SOURCE_FILE

work=$(mktemp -d)
cfg_dir="$worker_dir/.wrangler/e2e-$$"
gate_name="media-e2e-gate-$$"
wrangler_pid=""
repo=$(cd "$root/../.." && pwd)
app_stage=""
[[ -x "$repo/node_modules/.bin/tsx" ]] && app_stage=1
vault="vault-$(openssl rand -hex 12)"
volume="media-e2e-vault-$$"
sftp_name="media-e2e-sftp-$$"
pg_name="media-e2e-pg-$$"
cdn_pid=""
PG_PORT=${PG_PORT:-15432}
CDN_PORT=${CDN_PORT:-18190}
SFTP_PORT=${SFTP_PORT:-12222}
cleanup() {
  # E2E_LOGS=<dir> keeps the gate, Worker, app and migration logs.
  [[ -n ${E2E_LOGS:-} ]] && mkdir -p "$E2E_LOGS" && cp "$work"/*.log "$E2E_LOGS"/ 2>/dev/null
  [[ -n $wrangler_pid ]] && kill "$wrangler_pid" 2>/dev/null || true
  [[ -n $cdn_pid ]] && kill "$cdn_pid" 2>/dev/null || true
  docker rm -f "$gate_name" "$sftp_name" "$pg_name" >/dev/null 2>&1 || true
  docker volume rm "$volume" >/dev/null 2>&1 || true
  rm -rf "$work" "$cfg_dir"
}
trap cleanup EXIT

API_KEY=$(openssl rand -hex 24)
MEDIA_SIGNING_KEY=$(openssl rand -hex 32)
HOSTBRR_SIGNING_KEY=$(openssl rand -hex 32)
BUNNY_TOKEN_KEY=$(openssl rand -hex 32)
ORIGIN_SECRET=$(openssl rand -hex 24)

failures=0
step() { printf '\n## %s\n' "$*"; }
check() { # check <what> <actual> <expected regex>
  if [[ $2 =~ ^($3)$ ]]; then
    printf 'PASS  %-58s %s\n' "$1" "$2"
  else
    printf 'FAIL  %-58s got "%s", want %s\n' "$1" "$2" "$3"
    failures=$((failures + 1))
  fi
}
sha() { openssl dgst -sha256 -r | cut -c1-16; }

# call <method> <path> [json]: sets CODE and BODY
call() {
  local args=(-s -X "$1" -H "authorization: Bearer $API_KEY" -w $'\n%{http_code}')
  [[ $# -ge 3 ]] && args+=(-H 'content-type: application/json' --data "$3")
  local out
  out=$(curl "${args[@]}" "$WORKER$2")
  CODE=${out##*$'\n'}
  BODY=${out%$'\n'*}
}
report() { # report <path> <viewer> <seconds>: what the app server sends; prints the JSON answer
  call POST /api/views/report "{\"path\":\"$1\",\"viewer\":\"$2\",\"watchedSeconds\":$3}"
  echo "$BODY"
}
beacon() { # beacon <token> <seconds>: prints the JSON answer
  curl -s -X POST -H 'content-type: text/plain;charset=UTF-8' \
    --data "{\"token\":\"$1\",\"watchedSeconds\":$2}" "$WORKER/api/views"
}
wait_tier() { # wait_tier <id> <tier> <seconds>
  local deadline=$((SECONDS + $3)) tier=""
  while ((SECONDS < deadline)); do
    call GET "/api/videos/$1"
    tier=$(jq -r .tier <<<"$BODY")
    [[ $tier == "$2" ]] && break
    sleep 1
  done
  echo "$tier"
}

step "Setup"
ffmpeg -hide_banner -loglevel error -f lavfi -i testsrc=duration=20:size=640x360:rate=25 \
  -f lavfi -i sine=frequency=440:duration=20 -c:v libx264 -preset ultrafast -pix_fmt yuv420p \
  -c:a aac -movflags +faststart -y "$work/e2e.mp4"
size=$(wc -c <"$work/e2e.mp4" | tr -d ' ')
want=$(sha <"$work/e2e.mp4")
echo "test video: 20 s, 640x360 H.264/AAC, faststart, $size bytes, sha256 $want..."

sftp_pass=$(openssl rand -hex 12)
if [[ -n $app_stage ]]; then
  # The StorageBox stand-in: an SFTP server writing into the vault that LiteSpeed serves.
  docker volume create "$volume" >/dev/null
  docker run -d --name "$sftp_name" -p "127.0.0.1:$SFTP_PORT:22" -v "$volume:/home/media/vault" \
    atmoz/sftp:latest "media:$sftp_pass:1001" >/dev/null
fi
NAME=$gate_name KEEP=1 PORT=$GATE_PORT KEY=$HOSTBRR_SIGNING_KEY ORIGIN_SECRET=$ORIGIN_SECRET VAULT=$vault \
  VAULT_VOLUME=${app_stage:+$volume} SOURCE_FILE="$work/e2e.mp4" "$root/hostbrr/test/litespeed-docker.sh" >"$work/gate.log" 2>&1 ||
  { cat "$work/gate.log"; echo "gate smoke test failed"; exit 1; }
echo "HostBrr gate: $(grep -E '^LiteSpeed/' "$work/gate.log" | head -1) on $GATE ($(grep -cE '^PASS' "$work/gate.log") smoke checks passed)"
# The SFTP user writes new uploads into the vault's media/ folder.
[[ -n $app_stage ]] && docker exec "$gate_name" chown -R 1001:1001 "/var/www/vhosts/localhost/html/$vault/media"

# Worker config = wrangler.jsonc (the live config) with the box, base URL and failover zone pointed at this test.
mkdir -p "$cfg_dir"
node - "$worker_dir/wrangler.jsonc" "$cfg_dir/wrangler.json" "$GATE" "$WORKER" "$BUNNY_BASE" <<'NODE'
const fs = require("fs");
const [src, dest, gate, workerUrl, bunny] = process.argv.slice(2);
const json = fs.readFileSync(src, "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
const cfg = JSON.parse(json);
delete cfg.$schema;
cfg.main = "../../src/index.ts";
cfg.d1_databases[0].migrations_dir = "../../migrations";
delete cfg.account_id; // local run: no Cloudflare account
cfg.vars.MEDIA_BASE_URL = workerUrl;
cfg.vars.HOSTBRR_BOXES = { box1: { baseUrl: gate, bunnyBaseUrl: bunny } };
fs.writeFileSync(dest, JSON.stringify(cfg, null, 2));
NODE
printf 'API_KEY=%s\nMEDIA_SIGNING_KEY=%s\nHOSTBRR_SIGNING_KEY=%s\nBUNNY_TOKEN_KEY=%s\n' \
  "$API_KEY" "$MEDIA_SIGNING_KEY" "$HOSTBRR_SIGNING_KEY" "$BUNNY_TOKEN_KEY" >"$cfg_dir/.dev.vars"

cd "$worker_dir"
npx wrangler d1 migrations apply media-db --local -c "$cfg_dir/wrangler.json" --persist-to "$work/state" >"$work/migrate.log" 2>&1 ||
  { cat "$work/migrate.log"; exit 1; }
npx wrangler dev -c "$cfg_dir/wrangler.json" --ip 127.0.0.1 --port "$WORKER_PORT" --persist-to "$work/state" \
  --test-scheduled --log-level warn >"$work/wrangler.log" 2>&1 &
wrangler_pid=$!
for _ in $(seq 1 60); do curl -s -o /dev/null "$WORKER/healthz" && break; sleep 1; done
check "media Worker up (wrangler dev, local D1/R2/Workflows)" "$(curl -s -o /dev/null -w '%{http_code}' "$WORKER/healthz")" 200

step "1. Register an old video: stays cold, streams from HostBrr"
call PUT /api/videos/e2e1 "{\"box\":\"box1\",\"path\":\"$FILE\",\"sizeBytes\":$size,\"durationSec\":20,\"publishedAt\":\"2020-01-01T00:00:00Z\"}"
check "PUT /api/videos/e2e1" "$CODE" 201
check "tier" "$(jq -r .tier <<<"$BODY")" cold
check "content type from extension" "$(jq -r .contentType <<<"$BODY")" video/mp4
call GET "/api/playback/e2e1?viewer=alice"
check "playback source" "$(jq -r .source <<<"$BODY")" hostbrr
url=$(jq -r .url <<<"$BODY")
check "URL points at the HostBrr box" "${url%%/v/*}" "$GATE"
check "meaningful after (20% of 20 s)" "$(jq -r .meaningfulAfterSeconds <<<"$BODY")" 4
check "asks for progress reports (HostBrr)" "$(jq -r .progressIntervalSeconds <<<"$BODY")" 60
check "Range 0-1023 from HostBrr" "$(curl -s -o /dev/null -w '%{http_code}' -r 0-1023 "$url")" 206
check "full download from HostBrr matches master" "$(curl -s "$url" | sha)" "$want"
check "unsigned HostBrr URL" "$(curl -s -o /dev/null -w '%{http_code}' "${url%%\?*}")" 403

step "2. Meaningful views: one person replaying is one viewer, a replayed beacon counts once"
t1=$(jq -r .viewToken <<<"$BODY")
check "view below the threshold" "$(beacon "$t1" 2)" '\{"counted":false\}'
check "alice: meaningful view" "$(beacon "$t1" 4.5)" '\{"counted":true\}'
check "replayed beacon" "$(beacon "$t1" 4.5)" '\{"counted":false,"reason":"already counted"\}'
for _ in 1 2; do
  call GET "/api/playback/e2e1?viewer=alice"
  beacon "$(jq -r .viewToken <<<"$BODY")" 4.5 >/dev/null
done
call GET "/api/playback/e2e1?viewer=bob"
check "bob: meaningful view" "$(beacon "$(jq -r .viewToken <<<"$BODY")" 4.5)" '\{"counted":true\}'
call GET /api/videos/e2e1
check "still cold: 4 views but only 2 viewers" "$(jq -c '{tier, viewersInWindow, meaningfulViewsInWindow}' <<<"$BODY")" \
  '\{"tier":"cold","viewersInWindow":2,"meaningfulViewsInWindow":4\}'
check "forged token" "$(curl -s -o /dev/null -w '%{http_code}' -X POST --data '{"token":"x.y","watchedSeconds":9}' "$WORKER/api/views")" 403

step "3. A third viewer promotes: Workflow copies HostBrr -> R2"
call GET "/api/playback/e2e1?viewer=carol"
check "carol: meaningful view" "$(beacon "$(jq -r .viewToken <<<"$BODY")" 4.5)" '\{"counted":true\}'
start=$SECONDS
check "tier after promotion" "$(wait_tier e2e1 hot 90)" hot
echo "      promotion took $((SECONDS - start)) s"
call GET /api/videos/e2e1
check "R2 key" "$(jq -r .r2Key <<<"$BODY")" 'v/e2e1/1\.mp4'

step "4. Hot video streams from R2 through the Worker"
call GET /api/playback/e2e1
check "playback source" "$(jq -r .source <<<"$BODY")" r2
url=$(jq -r .url <<<"$BODY")
check "URL points at the media Worker" "${url%%/v/*}" "$WORKER"
check "full download from R2 matches master" "$(curl -s "$url" | sha)" "$want"
check "Range 100-199" "$(curl -s -o /dev/null -w '%{http_code}' -r 100-199 "$url")" 206
check "Content-Range" "$(curl -s -o /dev/null -D - -r 100-199 "$url" | tr -d '\r' | awk -F': ' 'tolower($1)=="content-range"{print $2}')" "bytes 100-199/$size"
check "X-Content-Type-Options" "$(curl -s -o /dev/null -D - -r 0-0 "$url" | tr -d '\r' | awk -F': ' 'tolower($1)=="x-content-type-options"{print $2}')" nosniff
last=${url: -1}
check "tampered signature" "$(curl -s -o /dev/null -w '%{http_code}' "${url%?}$([[ $last == A ]] && echo B || echo A)")" 403

step "5. Failover switch"
call PUT /api/delivery '{"mode":"bunny"}'
call GET /api/playback/e2e1
check "mode bunny: source" "$(jq -r .source <<<"$BODY")" bunny
check "mode bunny: Bunny HS256 URL" "$(jq -r .url <<<"$BODY" | sed -E 's/token=HS256-[A-Za-z0-9_-]{43}/token=HS256-<sig>/; s/expires=[0-9]+/expires=<exp>/')" \
  "$BUNNY_BASE/v/$FILE\?token=HS256-<sig>&expires=<exp>"
call PUT /api/delivery '{"mode":"hostbrr"}'
call GET /api/playback/e2e1
check "mode hostbrr: source" "$(jq -r .source <<<"$BODY")" hostbrr
check "mode hostbrr: Range from HostBrr" "$(curl -s -o /dev/null -w '%{http_code}' -r 0-99 "$(jq -r .url <<<"$BODY")")" 206
call PUT /api/delivery '{"mode":"auto"}'
call GET /api/playback/e2e1
check "mode auto: back on R2" "$(jq -r .source <<<"$BODY")" r2
curl -s -o /dev/null "$WORKER/cdn-cgi/handler/scheduled?cron=*+*+*+*+*" || curl -s -o /dev/null "$WORKER/__scheduled?cron=*+*+*+*+*"
call GET /api/delivery
check "health cron ran, R2 healthy" "$(jq -c '{mode, degraded: .health.degraded}' <<<"$BODY")" '\{"mode":"auto","degraded":false\}'

step "6. Replacing the file demotes, and the old R2 copy is never revived"
call PUT /api/videos/e2e1 "{\"box\":\"box1\",\"path\":\"$FILE\",\"sizeBytes\":$((size + 1)),\"durationSec\":20,\"publishedAt\":\"2020-01-01T00:00:00Z\"}"
check "re-register with a different size" "$(jq -r .tier <<<"$BODY")" demoting
for _ in 1 2 3; do
  call GET /api/playback/e2e1
  beacon "$(jq -r .viewToken <<<"$BODY")" 4.5 >/dev/null
done
call POST /api/videos/e2e1/promote
sleep 2
call GET /api/videos/e2e1
check "still demoting after 3 views and a manual promote" "$(jq -r .tier <<<"$BODY")" demoting
call GET /api/playback/e2e1
check "served from HostBrr, not the stale copy" "$(jq -r .source <<<"$BODY")" hostbrr
call PUT /api/videos/e2e1 "{\"box\":\"box1\",\"path\":\"$FILE\",\"sizeBytes\":$size,\"durationSec\":20,\"publishedAt\":\"2020-01-01T00:00:00Z\"}"

step "7. One viewer streaming the whole file from HostBrr promotes it (bandwidth rule)"
call PUT /api/videos/e2e3 "{\"box\":\"box1\",\"path\":\"$FILE\",\"sizeBytes\":$size,\"durationSec\":20,\"publishedAt\":\"2020-01-01T00:00:00Z\"}"
call GET "/api/playback/e2e3?viewer=dave"
t3=$(jq -r .viewToken <<<"$BODY")
check "dave: meaningful view" "$(beacon "$t3" 4.5)" '\{"counted":true\}'
echo "      watching for real: the Worker refuses more watch time than the token's age"
sleep 16
beacon "$t3" 20 >/dev/null
start=$SECONDS
check "tier with 1 viewer, 100% streamed from HostBrr" "$(wait_tier e2e3 hot 90)" hot
echo "      promotion took $((SECONDS - start)) s"
call GET /api/videos/e2e3
check "estimated HostBrr bytes = file size" "$(jq -r .hostbrrBytesInWindow <<<"$BODY")" "$size"
call GET /api/playback/e2e3
check "R2 copy matches master" "$(curl -s "$(jq -r .url <<<"$BODY")" | sha)" "$want"

step "8. A recent upload follows the 3-viewer rule"
call PUT /api/videos/e2e2 "{\"box\":\"box1\",\"path\":\"$FILE\",\"sizeBytes\":$size,\"durationSec\":20}"
check "PUT /api/videos/e2e2 (published now)" "$CODE" 201
check "nobody has watched it: stays on HostBrr" "$(jq -r .tier <<<"$BODY")" cold
for viewer in erin frank; do
  call GET "/api/playback/e2e2?viewer=$viewer"
  check "$viewer: meaningful view" "$(beacon "$(jq -r .viewToken <<<"$BODY")" 4.5)" '\{"counted":true\}'
done
call GET /api/videos/e2e2
check "two viewers of a recent upload: still cold" "$(jq -r .tier <<<"$BODY")" cold
call GET "/api/playback/e2e2?viewer=gina"
check "gina: meaningful view" "$(beacon "$(jq -r .viewToken <<<"$BODY")" 4.5)" '\{"counted":true\}'
start=$SECONDS
check "tier after its third viewer" "$(wait_tier e2e2 hot 90)" hot
echo "      promotion took $((SECONDS - start)) s"
call GET /api/playback/e2e2
check "R2 copy matches master" "$(curl -s "$(jq -r .url <<<"$BODY")" | sha)" "$want"

step "9. Fake watch time is capped by real time"
# A 10-minute video (registration only: nothing is copied, so no file is needed).
call PUT /api/videos/e2e4 '{"box":"box1","path":"2026/10/long-talk.mp4","sizeBytes":6000000,"durationSec":600,"publishedAt":"2020-01-01T00:00:00Z"}'
check "whole 10-minute watch claimed at once" "$(report 2026/10/long-talk.mp4 mallory 600)" '\{"counted":false\}'
call GET /api/videos/e2e4
check "credited: 5 s, not 600 s (bytes at 10 kB/s)" "$(jq -r .hostbrrBytesInWindow <<<"$BODY")" 50000
sleep 7
report 2026/10/long-talk.mp4 mallory 600 >/dev/null
call GET /api/videos/e2e4
check "7 s later: about 12 s credited in all" "$(($(jq -r .hostbrrBytesInWindow <<<"$BODY") / 10000))" '1[12]'
check "still cold (no viewers, no bandwidth)" "$(jq -r .tier <<<"$BODY")" cold

step "10. Manual demote and delete"
call POST /api/videos/e2e2/demote
check "demote" "$(jq -r .tier <<<"$BODY")" demoting
call GET /api/playback/e2e2
check "demoting video streams from HostBrr" "$(jq -r .source <<<"$BODY")" hostbrr
call DELETE /api/videos/e2e2
check "DELETE without saying which file" "$CODE" 400
call DELETE "/api/videos/e2e2?path=2026/10/other.mp4"
check "DELETE for another file with the same id" "$CODE" 409
call DELETE "/api/videos/e2e2?path=$FILE"
check "DELETE /api/videos/e2e2?path=<its file>" "$CODE" 204
call GET /api/playback/e2e2
check "playback after delete" "$CODE" 404
call GET /api/videos/nope
check "unknown video" "$CODE" 404
check "API without key" "$(curl -s -o /dev/null -w '%{http_code}' "$WORKER/api/videos/e2e1")" 401

echo
if [[ -n $app_stage ]]; then
  fingerprint=$(ssh-keyscan -p "$SFTP_PORT" -t ed25519 127.0.0.1 2>/dev/null | ssh-keygen -lf - | awk '{print $2}')
  (cd "$repo" && MEDIA_TIERING_ENABLED=true MEDIA_BASE_URL="$WORKER" MEDIA_API_KEY="$API_KEY" MEDIA_HOSTBRR_BOX=box1 \
    HOSTBRR_SFTP_HOST=127.0.0.1 HOSTBRR_SFTP_PORT="$SFTP_PORT" HOSTBRR_SFTP_USER=media HOSTBRR_SFTP_PASSWORD="$sftp_pass" \
    HOSTBRR_SFTP_HOST_FINGERPRINT="$fingerprint" HOSTBRR_VAULT_DIR=/vault BUNNY_CDN_BASE=https://zone-one.b-cdn.net \
    E2E_GATE="$GATE" E2E_ORIGIN_SECRET="$ORIGIN_SECRET" \
    npx tsx services/media-tiering/test/app-integration.ts "$work/e2e.mp4") >"$work/app.log" 2>&1 || true
  grep -E '^(##|PASS|FAIL)' "$work/app.log" | sed 's/^##/\n##/'
  app_checks=$(grep -cE '^(PASS|FAIL)' "$work/app.log" || true)
  failures=$((failures + $(grep -c '^FAIL' "$work/app.log" || true)))
  if ((app_checks < 27)); then
    echo "App stage stopped early:"; tail -20 "$work/app.log"; failures=$((failures + 1))
  fi

  step "16. Library migration: existing Bunny videos move to HostBrr"
  # The app's database (all Prisma migrations) with a post video (720p + 480p) and a
  # Google Drive import (no renditions), and a static server standing in for the Bunny CDN.
  docker run -d --name "$pg_name" -e POSTGRES_PASSWORD=e2e -e POSTGRES_DB=amanah -p "127.0.0.1:$PG_PORT:5432" \
    postgres:17-alpine >/dev/null
  for _ in $(seq 1 30); do docker exec "$pg_name" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done
  sleep 2
  DB="postgresql://postgres:e2e@127.0.0.1:$PG_PORT/amanah"
  (cd "$repo" && DATABASE_URL="$DB" npx prisma migrate deploy) >"$work/prisma.log" 2>&1 ||
    { tail -20 "$work/prisma.log"; failures=$((failures + 1)); }
  check "Prisma migrations applied" "$(grep -c 'migrations have been successfully applied\|All migrations have been successfully applied' "$work/prisma.log")" '[1-9]'
  mkdir -p "$work/bunny/videos"
  for f in e2e-legacy_720p e2e-legacy_480p drive-import; do cp "$work/e2e.mp4" "$work/bunny/videos/$f.mp4"; done
  python3 -m http.server "$CDN_PORT" --bind 127.0.0.1 --directory "$work/bunny" >/dev/null 2>&1 &
  cdn_pid=$!
  psql -q "$DB" >/dev/null <<'SQL'
INSERT INTO "User" (id) VALUES ('e2e-user');
INSERT INTO "Post" (id, "userId") VALUES (9001, 'e2e-user');
INSERT INTO "VisualMedia" ("userId", "postId", "fileName", type) VALUES ('e2e-user', 9001, 'videos/e2e-legacy_720p.mp4', 'VIDEO');
INSERT INTO "Video" (id, "uploaderId", title, "originalFile", "videoFileName", "createdAt", "postId", status)
  VALUES (9001, 'e2e-user', 'legacy post video', 'videos/e2e-legacy_720p.mp4', 'videos/e2e-legacy_720p.mp4', '2021-05-01', 9001, 'READY');
INSERT INTO "VideoTranscode" ("videoId", quality, "filePath", status) VALUES
  (9001, 'P720', 'videos/e2e-legacy_720p.mp4', 'READY'),
  (9001, 'P480', 'videos/e2e-legacy_480p.mp4', 'READY');
INSERT INTO "Video" (id, "uploaderId", title, "originalFile", "createdAt", status)
  VALUES (9002, 'e2e-user', 'drive import', 'videos/drive-import.mp4', '2022-03-01', 'READY');
SQL
  migrate() {
    (cd "$repo" && DATABASE_URL="$DB" BUNNY_CDN_BASE="http://127.0.0.1:$CDN_PORT" MEDIA_BASE_URL="$WORKER" MEDIA_API_KEY="$API_KEY" \
      MEDIA_HOSTBRR_BOX=box1 HOSTBRR_SFTP_HOST=127.0.0.1 HOSTBRR_SFTP_PORT="$SFTP_PORT" HOSTBRR_SFTP_USER=media \
      HOSTBRR_SFTP_PASSWORD="$sftp_pass" HOSTBRR_SFTP_HOST_FINGERPRINT="$fingerprint" HOSTBRR_VAULT_DIR=/vault \
      npx tsx scripts/migrate-videos-to-hostbrr.ts "$@") 2>&1
  }
  check "dry run" "$(migrate | head -1)" '3 file\(s\) to move from Bunny to HostBrr \(dry run; add --apply\)'
  check "dry run changes nothing" "$(psql -tAq "$DB" -c 'SELECT count(*) FROM "VideoTranscode" WHERE "filePath" LIKE '"'"'media/%'"'"'')" 0
  migrate --apply >"$work/migrate.log"
  check "--apply" "$(tail -1 "$work/migrate.log" | sed -E 's/, [0-9.]+ GB//')" 'Moved 3 file\(s\); 0 failed\.'
  check "renditions repointed" "$(psql -tAq "$DB" -c 'SELECT string_agg("filePath", '"'"' '"'"' ORDER BY quality) FROM "VideoTranscode" WHERE "videoId" = 9001')" \
    'media/e2e-legacy_480p.mp4 media/e2e-legacy_720p.mp4'
  check "Video and post media repointed" "$(psql -tAq "$DB" -c 'SELECT v."originalFile" || '"'"' '"'"' || v."videoFileName" || '"'"' '"'"' || m."fileName" FROM "Video" v, "VisualMedia" m WHERE v.id = 9001 AND m."postId" = 9001')" \
    'media/e2e-legacy_720p.mp4 media/e2e-legacy_720p.mp4 media/e2e-legacy_720p.mp4'
  check "original without renditions repointed" "$(psql -tAq "$DB" -c 'SELECT "originalFile" FROM "Video" WHERE id = 9002')" 'media/drive-import.mp4'
  call GET /api/videos/e2e-legacy_720p
  check "registered with its original date: cold" "$(jq -c '{tier, publishedAt}' <<<"$BODY")" '\{"tier":"cold","publishedAt":"2021-05-01T00:00:00.000Z"\}'
  check "duration probed from the file" "$(jq -r '.durationSec | floor' <<<"$BODY")" '(19|20)'
  check "plays through the media router from HostBrr" "$(curl -sL "$WORKER/media/e2e-legacy_720p.mp4" | sha)" "$want"
  check "re-run has nothing left to move" "$(migrate --apply | head -1)" '0 file\(s\) to move from Bunny to HostBrr'

  (cd "$repo" && NODE_OPTIONS=--conditions=react-server DATABASE_URL="$DB" MEDIA_BASE_URL="$WORKER" MEDIA_API_KEY="$API_KEY" \
    MEDIA_HOSTBRR_BOX=box1 HOSTBRR_SFTP_HOST=127.0.0.1 HOSTBRR_SFTP_PORT="$SFTP_PORT" HOSTBRR_SFTP_USER=media \
    HOSTBRR_SFTP_PASSWORD="$sftp_pass" HOSTBRR_SFTP_HOST_FINGERPRINT="$fingerprint" HOSTBRR_VAULT_DIR=/vault \
    E2E_GATE="$GATE" E2E_ORIGIN_SECRET="$ORIGIN_SECRET" \
    npx tsx services/media-tiering/test/usage-integration.ts "$work/e2e.mp4") >"$work/usage.log" 2>&1 || true
  grep -E '^(##|PASS|FAIL)' "$work/usage.log" | sed 's/^##/\n##/'
  failures=$((failures + $(grep -c '^FAIL' "$work/usage.log" || true)))
  if (($(grep -cE '^(PASS|FAIL)' "$work/usage.log" || true) < 16)); then
    echo "Usage checks stopped early:"; tail -20 "$work/usage.log"; failures=$((failures + 1))
  fi
else
  printf '\n(App stage skipped: run `npm ci` in the repository root to include it.)\n'
fi

if ((failures > 0)); then
  echo "$failures check(s) failed. Worker log:"
  tail -40 "$work/wrangler.log"
  exit 1
fi
echo "End-to-end: all checks passed"
