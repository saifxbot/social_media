#!/usr/bin/env bash
# Runs public_html (serve.php + both .htaccess files) on a real LiteSpeed server in Docker
# and points smoke-test.sh at it.
#
#   hostbrr/test/litespeed-docker.sh                 # production mode (X-LiteSpeed-Location)
#   DELIVERY=php hostbrr/test/litespeed-docker.sh    # PHP streaming fallback
#
# The LiteSpeed Enterprise image downloads LiteSpeed's free trial license when it starts.
# KEEP=1 leaves the container running afterwards. NAME, KEY, ORIGIN_SECRET, VAULT,
# VAULT_VOLUME (a Docker volume mounted as the vault, e.g. shared with an SFTP server) and
# SOURCE_FILE (a video to serve instead of random bytes) let other tests reuse it.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
hostbrr=$(dirname "$here")
IMAGE=${IMAGE:-litespeedtech/litespeed:latest}
DELIVERY=${DELIVERY:-litespeed}
PORT=${PORT:-18080}
name=${NAME:-hostbrr-gate-test-$$}
work=$(mktemp -d)
cleanup() {
  if [[ -z ${KEEP:-} ]]; then docker rm -f "$name" >/dev/null 2>&1 || true; fi
  rm -rf "$work"
}
trap cleanup EXIT

key=${KEY:-$(openssl rand -hex 32)}
origin_secret=${ORIGIN_SECRET:-$(openssl rand -hex 24)}
vault=${VAULT:-vault-$(openssl rand -hex 8)}
file="2026/10/smoke-test.mp4"

# Same layout as the box: public_html/ with the vault inside, media-config.php one level up.
mkdir -p "$work/public_html"
cp -R "$hostbrr/public_html/." "$work/public_html/"
mv "$work/public_html/vault" "$work/public_html/$vault"
mkdir -p "$work/public_html/$vault/$(dirname "$file")"
if [[ -n ${SOURCE_FILE:-} ]]; then
  cp "$SOURCE_FILE" "$work/public_html/$vault/$file"
else
  head -c 3000000 /dev/urandom >"$work/public_html/$vault/$file"
fi
# The same file under the app's own path, as the media pipeline stores new uploads.
routed="media/smoke-test.mp4"
mkdir -p "$work/public_html/$vault/media"
cp "$work/public_html/$vault/$file" "$work/public_html/$vault/$routed"
cat >"$work/media-config.php" <<PHP
<?php
return [
    'signing_keys' => ['$key'],
    'bunny_origin_secret' => '$origin_secret',
    'delivery' => '$DELIVERY',
    'internal_prefix' => '/$vault',
    'media_root' => __DIR__ . '/html/$vault',
    'max_ttl_seconds' => 7 * 3600,
];
PHP

docroot=/var/www/vhosts/localhost
mounts=()
[[ -n ${VAULT_VOLUME:-} ]] && mounts=(-v "$VAULT_VOLUME:$docroot/html/$vault")
docker run -d --name "$name" -p "127.0.0.1:$PORT:80" ${mounts[@]+"${mounts[@]}"} "$IMAGE" >/dev/null
# Drop the image's demo pages, keeping a mounted vault in place.
docker exec "$name" find "$docroot/html" -mindepth 1 -maxdepth 1 -not -name "$vault" -exec rm -rf {} +
docker cp "$work/public_html/." "$name:$docroot/html/"
docker cp "$work/media-config.php" "$name:$docroot/media-config.php"
# PHP runs as the owner of the document root, as on shared hosting.
docker exec "$name" sh -c "chown -R nobody:nogroup $docroot/html $docroot/media-config.php"

echo "Waiting for LiteSpeed on 127.0.0.1:$PORT ..."
for _ in $(seq 1 60); do
  if curl -s -o /dev/null "http://127.0.0.1:$PORT/"; then break; fi
  sleep 1
done
docker exec "$name" /usr/local/lsws/bin/lshttpd -v 2>/dev/null | head -1 || true
echo "delivery=$DELIVERY"
echo

status=0
BASE_URL="http://127.0.0.1:$PORT" SIGNING_KEY="$key" FILE="$file" VAULT="$vault" ORIGIN_SECRET="$origin_secret" \
  ROUTED_FILE="$routed" "$hostbrr/smoke-test.sh" || status=$?

if ((status == 0)); then
  # A copied example config (public placeholder key and folder name) must refuse to serve.
  docker cp "$hostbrr/media-config.example.php" "$name:$docroot/media-config.php"
  docker exec "$name" chown nobody:nogroup "$docroot/media-config.php"
  sleep 3 # PHP's opcache rechecks included files every 2 s
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/v/$file")
  if [[ $code == 500 ]]; then
    printf 'PASS  %-50s %s\n' "example config left in place" "$code"
  else
    printf 'FAIL  %-50s got "%s", want 500\n' "example config left in place" "$code"
    status=1
  fi
  # Put the real config back for anything that keeps using this container (KEEP=1).
  docker cp "$work/media-config.php" "$name:$docroot/media-config.php"
  docker exec "$name" chown nobody:nogroup "$docroot/media-config.php"
  sleep 3
fi

if ((status != 0)); then
  echo
  echo "--- LiteSpeed error log (last 30 lines)"
  docker exec "$name" sh -c 'tail -30 /usr/local/lsws/logs/error.log' || true
fi
exit "$status"
