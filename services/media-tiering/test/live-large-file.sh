#!/usr/bin/env bash
# Live test of a large (multi-part) copy: a random file goes onto the real HostBrr vault, is
# registered with the deployed media Worker, streams cold from HostBrr, is promoted to R2, and
# streams hot from R2, with the bytes checked each way. The default size is 200 MiB + 12345
# bytes: four 64 MiB parts, the last one short. Everything it creates is removed at the end.
#
#   services/media-tiering/test/live-large-file.sh            # from the repository root, after `npm ci`
#   SIZE_BYTES=$((1024*1024*1024)) TIMEOUT=1800 services/media-tiering/test/live-large-file.sh
#
# Settings (environment):
#   ENV_FILE    file with MEDIA_API_KEY, MEDIA_BASE_URL and HOSTBRR_SFTP_* / HOSTBRR_VAULT_DIR
#               (default .env.local, relative to the repository root)
#   WORKER_URL  the media Worker (default: MEDIA_BASE_URL from ENV_FILE)
#   SIZE_BYTES  size of the test file (default 200 MiB + 12345 bytes)
#   ID          video id (default live-large-<unix time>); the file is media/<ID>.mp4
#   KEEP        1 leaves the video, its R2 copy and the vault file in place (default 0)
#   TIMEOUT     seconds to wait for the copy to R2 (default 900)
#
# In another terminal, `npx wrangler tail media-worker --format pretty` shows the copy:
# `copied_without_range` means Range was lost on the way and the whole-file path was used.
#
# The vault is written through the app's own SFTP code (live-vault.ts: password or key auth and
# the host-fingerprint check). Secrets are read from ENV_FILE and the environment; the API key
# goes to curl on stdin, never on a command line. A private key (HOSTBRR_SFTP_PRIVATE_KEY) is
# only read from .env.local / .env by live-vault.ts. Needs bash, curl, jq, shasum or sha256sum,
# and Node (npx tsx).
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../../.." && pwd)
cd "$root"

ENV_FILE=${ENV_FILE:-.env.local}
KEEP=${KEEP:-0}
TIMEOUT=${TIMEOUT:-900}
SIZE_BYTES=${SIZE_BYTES:-$((200 * 1024 * 1024 + 12345))}
ID=${ID:-live-large-$(date +%s)}
[[ -f $ENV_FILE ]] || { echo "ENV_FILE $ENV_FILE not found" >&2; exit 2; }

envval() {
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -1 | sed -e 's/^["'\'']//' -e 's/["'\'']$//'
}
MEDIA_API_KEY=$(envval MEDIA_API_KEY)
W=${WORKER_URL:-$(envval MEDIA_BASE_URL)}
W=${W%/}
[[ -n $MEDIA_API_KEY ]] || { echo "MEDIA_API_KEY missing in $ENV_FILE" >&2; exit 2; }
[[ -n $W ]] || { echo "set WORKER_URL, or MEDIA_BASE_URL in $ENV_FILE" >&2; exit 2; }
# live-vault.ts reads .env.local itself; this makes ENV_FILE count too (dotenv never overrides).
for name in HOSTBRR_SFTP_HOST HOSTBRR_SFTP_PORT HOSTBRR_SFTP_USER HOSTBRR_SFTP_PASSWORD HOSTBRR_SFTP_HOST_FINGERPRINT HOSTBRR_VAULT_DIR; do
  value=$(envval "$name")
  [[ -n $value ]] && export "$name=$value"
done

REMOTE="media/$ID.mp4"
work=$(mktemp -d)
FILE="$work/$ID.mp4"
failures=0
passes=0

sha() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256 | cut -d' ' -f1; else sha256sum | cut -d' ' -f1; fi
}
step() { printf '\n## %s\n' "$*"; }
check() { # check <what> <actual> <expected regex>
  if [[ $2 =~ ^($3)$ ]]; then
    printf 'PASS  %-58s %s\n' "$1" "$2"
    passes=$((passes + 1))
  else
    printf 'FAIL  %-58s got "%s", want %s\n' "$1" "$2" "$3"
    failures=$((failures + 1))
  fi
}
auth_cfg() { # curl config with the API key, read from stdin by `curl -K -`
  local key=${MEDIA_API_KEY//\\/\\\\}
  printf 'header = "authorization: Bearer %s"\n' "${key//\"/\\\"}"
}
# api <method> <path> [json]: sets CODE and BODY
api() {
  local args=(-s -X "$1" -K - -w $'\n%{http_code}')
  [[ $# -ge 3 ]] && args+=(-H 'content-type: application/json' --data "$3")
  local out
  out=$(curl "${args[@]}" "$W$2" < <(auth_cfg))
  CODE=${out##*$'\n'}
  BODY=${out%$'\n'*}
}
host_of() { local rest=${1#*://}; echo "${rest%%/*}"; }
path_of() { local rest=${1#*://}; rest=/${rest#*/}; echo "${rest%%\?*}"; }
header() { # header <name> <url> [curl args...]
  curl -s -o /dev/null -D - "${@:3}" "$2" | tr -d '\r' | awk -v h="$1" -F': ' 'tolower($1) == h { print $2 }'
}
vault() { npx tsx services/media-tiering/test/live-vault.ts "$@"; }

cleanup() {
  set +e
  if [[ $KEEP != 1 ]]; then
    api DELETE "/api/videos/$ID?path=media%2F$ID.mp4" >/dev/null 2>&1 # 404 and 409 are fine here
    vault delete "$REMOTE" >/dev/null 2>&1
  else
    echo "KEEP=1: left video $ID and $REMOTE in place"
  fi
  rm -rf "$work"
}
trap cleanup EXIT

step "Setup: $SIZE_BYTES random bytes as $REMOTE, Worker $W"
head -c "$SIZE_BYTES" /dev/urandom >"$FILE"
want=$(sha <"$FILE")
tailwant=$(tail -c 100 "$FILE" | sha)
echo "      sha256 ${want:0:16}..."
check "healthz" "$(curl -s -o /dev/null -w '%{http_code}' "$W/healthz")" 200

step "1. Upload to the HostBrr vault and register"
check "vault size after upload" "$(vault put "$FILE" "$REMOTE")" "$SIZE_BYTES"
api PUT "/api/videos/$ID" "{\"box\":\"box1\",\"path\":\"$REMOTE\",\"sizeBytes\":$SIZE_BYTES,\"durationSec\":600,\"publishedAt\":\"2020-01-01T00:00:00Z\"}"
check "PUT /api/videos/$ID" "$CODE" '200|201'
check "tier" "$(jq -r .tier <<<"$BODY")" cold

step "2. Cold: streams from HostBrr"
loc=$(curl -s -o /dev/null -w '%{redirect_url}' "$W/media/$ID.mp4")
if [[ -z $loc ]]; then
  check "router redirects" "no redirect" redirect
else
  check "redirect leaves the Worker" "$([[ $(host_of "$loc") != "$(host_of "$W")" ]] && echo yes || echo no)" yes
  check "Range 0-99" "$(curl -s -o /dev/null -w '%{http_code}' -r 0-99 "$loc")" 206
  check "Content-Range" "$(header content-range "$loc" -r 0-99)" "bytes 0-99/$SIZE_BYTES"
  check "full download from HostBrr matches" "$(curl -s --max-time 900 "$loc" | sha)" "$want"
fi

step "3. Promote: HostBrr -> R2 (a few minutes; watch with: npx wrangler tail media-worker --format pretty)"
api POST "/api/videos/$ID/promote"
check "POST promote" "$CODE" '200|202'
deadline=$((SECONDS + TIMEOUT))
start=$SECONDS
tier=""
while ((SECONDS < deadline)); do
  api GET "/api/videos/$ID"
  tier=$(jq -r .tier <<<"$BODY")
  [[ $tier == hot ]] && break
  if [[ $tier == cold && $(jq -r .promoteFailures <<<"$BODY") -gt 0 ]]; then
    echo "      copy failed: $(jq -r .lastError <<<"$BODY")"
    break
  fi
  sleep 5
done
check "tier after the copy" "$tier" hot
echo "      copy took $((SECONDS - start)) s (a whole-file answer shows as copied_without_range in the Worker log)"

step "4. Hot: streams from R2"
if [[ $tier == hot ]]; then
  loc=$(curl -s -o /dev/null -w '%{redirect_url}' "$W/media/$ID.mp4")
  check "redirect is the R2 path" "$(path_of "$loc")" "/v/$ID/[0-9]+\\.mp4"
  check "Range 0-99" "$(curl -s -o /dev/null -w '%{http_code}' -r 0-99 "$loc")" 206
  check "Content-Range" "$(header content-range "$loc" -r 0-99)" "bytes 0-99/$SIZE_BYTES"
  check "last 100 bytes match" "$(curl -s -r "$((SIZE_BYTES - 100))-" "$loc" | sha)" "$tailwant"
  check "full download from R2 matches" "$(curl -s --max-time 900 "$loc" | sha)" "$want"
else
  echo "SKIP  not hot, so the R2 checks are skipped"
fi

echo
echo "$passes passed, $failures failed"
if ((failures > 0)); then
  echo "FAIL"
  exit 1
fi
echo "PASS"
