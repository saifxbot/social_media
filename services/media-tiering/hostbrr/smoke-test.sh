#!/usr/bin/env bash
# Checks the HostBrr gate (serve.php + both .htaccess files) from the outside.
# Run it against the real box after every upload of public_html:
#
#   BASE_URL=https://cold1.example.com \
#   SIGNING_KEY='<HOSTBRR_SIGNING_KEY>' \
#   FILE=2026/10/87531.mp4 \
#   VAULT=vault-3f9c2a71d0e84b5c9a17e2d4b6c8f013 \
#   ORIGIN_SECRET='<bunny_origin_secret>' \
#   ./smoke-test.sh
#
# FILE is a video's path inside the vault folder (the "path" registered with the API).
# Use a file nobody is watching: the first section expects it not to have been played
# in the last 15 seconds. ORIGIN_SECRET is optional; set it once Bunny is configured.
# Needs bash, curl and perl. Secrets are read from the environment and never put on a
# command line (where `ps` would show them), and the vault folder name is never printed.
set -euo pipefail

: "${BASE_URL:?set BASE_URL}" "${SIGNING_KEY:?set SIGNING_KEY}" "${FILE:?set FILE}" "${VAULT:?set VAULT}"
export SIGNING_KEY
BASE_URL=${BASE_URL%/}
failures=0
warnings=0

# Same scheme as media-worker/src/signing.ts: base64url(HMAC-SHA256(key, "<path>\n<exp>")).
sign() {
  MSG=$(printf "%s\n%s" "$1" "$2") perl -MDigest::SHA=hmac_sha256 -MMIME::Base64 -e '
    my $sig = encode_base64(hmac_sha256($ENV{MSG}, $ENV{SIGNING_KEY}), "");
    $sig =~ tr{+/}{-_};
    $sig =~ s/=+$//;
    print $sig'
}
signed_url() {
  local exp=$(($(date +%s) + 3600))
  echo "$BASE_URL$1?exp=$exp&sig=$(sign "$1" "$exp")"
}
# URLs (which can contain the vault name) and the origin secret go to curl through its config on
# stdin, never the command line. --path-as-is: send "/../" exactly as written.
curl_cfg() { # curl_cfg <url> [origin secret]
  printf 'url = "%s"\n' "$1"
  [[ -n ${2:-} ]] && printf 'header = "X-Origin-Verify: %s"\n' "$2"
  return 0
}
status() { # status <url> [curl args...]
  curl -s -o /dev/null -w '%{http_code}' --path-as-is -K - "${@:2}" < <(curl_cfg "$1")
}
header() { # header <name> <url> [curl args...]
  curl -s -o /dev/null -D - --path-as-is -K - "${@:3}" < <(curl_cfg "$2") | tr -d '\r' |
    awk -v h="$1" -F': ' 'tolower($1) == h { print $2 }'
}

check() { # check <what> <actual> <expected regex>
  if [[ $2 =~ ^($3)$ ]]; then
    printf 'PASS  %-50s %s\n' "$1" "$2"
  else
    printf 'FAIL  %-50s got "%s", want %s\n' "$1" "$2" "$3"
    failures=$((failures + 1))
  fi
}
warn_unless() { # warn_unless <what> <actual> <expected regex>
  if [[ $2 =~ ^($3)$ ]]; then
    printf 'PASS  %-50s %s\n' "$1" "$2"
  else
    printf 'WARN  %-50s got "%s"\n' "$1" "$2"
    warnings=$((warnings + 1))
  fi
}

url=$(signed_url "/v/$FILE")
exp=$(($(date +%s) + 3600))
good=$(sign "/v/$FILE" "$exp")
last=${good: -1}
bad=${good%?}$([[ $last == A ]] && echo B || echo A)
old=$(($(date +%s) - 60))

echo "== refused requests"
vault_ok=no
[[ $VAULT =~ ^[A-Za-z0-9_-]{20,}$ ]] && vault_ok=yes
check "vault folder name is 20+ letters/digits/_-" "$vault_ok (${#VAULT} characters)" "yes .*"
check "direct vault URL" "$(status "$BASE_URL/$VAULT/$FILE")" '403|404'
check "/v/../ into the vault" "$(status "$BASE_URL/v/../$VAULT/$FILE")" '400|403|404'
check "/v/%2e%2e/ into the vault" "$(status "$BASE_URL/v/%2e%2e/$VAULT/$FILE")" '400|403|404'
check "/v/./../ into the vault" "$(status "$BASE_URL/v/./../$VAULT/$FILE")" '400|403|404'
check "vault folder listing" "$(status "$BASE_URL/$VAULT/")" '403|404'
check "vault .htaccess" "$(status "$BASE_URL/$VAULT/.htaccess")" '403|404'
root=$(curl -s -K - < <(curl_cfg "$BASE_URL/"))
check "site root is not a folder listing" "$(grep -ci 'index of /' <<<"$root" || true)" 0
check "vault name not in the site root" "$(grep -cF -f <(echo "$VAULT") <<<"$root" || true)" 0
check "tampered signature" "$(status "$BASE_URL/v/$FILE?exp=$exp&sig=$bad")" 403
check "expired URL" "$(status "$BASE_URL/v/$FILE?exp=$old&sig=$(sign "/v/$FILE" "$old")")" 403
check "unsigned URL" "$(status "$BASE_URL/v/$FILE")" 403
check "signature for a different file" "$(status "$BASE_URL/v/$FILE?exp=$exp&sig=$(sign /v/other.mp4 "$exp")")" 403
check "signed /v/../ path" "$(status "$(signed_url "/v/../$VAULT/$FILE")")" '400|403|404'
# A client's own p= must not swap the file the URL names (a CDN would cache it under that URL).
check "signed URL with p= for another file" "$(status "$url&p=other.mp4")" 404
check "signed folder URL" "$(status "$(signed_url "/v/$(dirname "$FILE")")")" 404
check "signed non-media file" "$(status "$(signed_url "/v/$FILE.part")")" 404
check "gate script called directly, unsigned" "$(status "$BASE_URL/serve.php?p=$FILE")" '403|404'
check "media-config.php above the web root" "$(status "$BASE_URL/../media-config.php")" '400|403|404'
if [[ -n ${ROUTED_FILE:-} ]]; then
  check "/$ROUTED_FILE without X-Origin-Verify" "$(status "$BASE_URL/$ROUTED_FILE")" 403
  check "/media/../ into the vault" "$(status "$BASE_URL/media/../$VAULT/$ROUTED_FILE")" '400|403|404'
fi

echo "== signed playback"
# The size from a one-byte range (OpenLiteSpeed drops Content-Length from PHP's HEAD responses).
size=$(header content-range "$url" -r 0-0 | sed 's#.*/##')
check "HEAD signed URL" "$(status "$url" -I)" 200
check "file size from Content-Range" "${size:-missing}" '[1-9][0-9]*'
check "Content-Length of a range" "$(header content-length "$url" -r 0-99)" 100
check "Content-Type is audio/video" "$(header content-type "$url" -I)" '(video|audio)/[a-z0-9.+-]+.*'
before=$warnings
warn_unless "X-Content-Type-Options" "$(header x-content-type-options "$url" -I)" nosniff
if ((warnings > before)); then
  echo "      OpenLiteSpeed ignores Header lines in .htaccess, so it cannot add this header."
  echo "      The Content-Type serve.php sets from the file extension is still correct."
fi
check "Range 0-99" "$(status "$url" -r 0-99)" 206
check "Content-Range" "$(header content-range "$url" -r 0-99)" "bytes 0-99/$size"
check "Range body is 100 bytes" "$(curl -s -r 0-99 -K - < <(curl_cfg "$url") | wc -c | tr -d ' ')" 100
check "Range from the last 100 bytes" "$(status "$url" -r "-100")" 206
check "Range past the end" "$(status "$url" -r "$size-")" 416
leaked=$(header x-litespeed-location "$url" -I)
check "internal path not leaked" "$([[ -n $leaked ]] && echo leaked || echo none)" none

# LiteSpeed Enterprise serves a file that serve.php has just handed out straight from
# the vault for about 15 seconds, whatever .htaccess says. OpenLiteSpeed doesn't.
echo "== right after playback"
before=$warnings
for round in 1 2; do
  curl -s -o /dev/null -r 0-99 -K - < <(curl_cfg "$url")
  warn_unless "direct vault URL, round $round" "$(status "$BASE_URL/$VAULT/$FILE")" '403|404'
  warn_unless "/v/../ into the vault, round $round" "$(status "$BASE_URL/v/../$VAULT/$FILE")" '400|403|404'
done
if ((warnings > before)); then
  echo "      This server serves a just-played file straight from the vault folder for a few"
  echo "      seconds (LiteSpeed Enterprise does). Only someone who knows the vault folder name"
  echo "      can use that, so keep the name secret: never link, log or reuse it."
fi

if [[ -n ${ORIGIN_SECRET:-} ]]; then
  echo "== Bunny origin pulls"
  origin_status() { # origin_status <secret> <url> [curl args...]
    curl -s -o /dev/null -w '%{http_code}' --path-as-is -K - "${@:3}" < <(curl_cfg "$2" "$1")
  }
  check "X-Origin-Verify header" "$(origin_status "$ORIGIN_SECRET" "$BASE_URL/v/$FILE" -I)" 200
  check "Range with X-Origin-Verify" "$(origin_status "$ORIGIN_SECRET" "$BASE_URL/v/$FILE" -r 0-99)" 206
  check "wrong X-Origin-Verify" "$(origin_status nope "$BASE_URL/v/$FILE" -I)" 403
  # Origin pulls get the file their URL names, and only media files.
  check "origin pull with p= for another file" "$(origin_status "$ORIGIN_SECRET" "$BASE_URL/v/$FILE?p=other.mp4" -I)" 404
  folder="$BASE_URL/v/$(dirname "$FILE")"
  check "origin pull of a folder" "$(origin_status "$ORIGIN_SECRET" "$folder" -I)" 404
  redirect=$(curl -s -o /dev/null -D - -K - < <(curl_cfg "$folder" "$ORIGIN_SECRET") | tr -d '\r' | awk -F': ' 'tolower($1) == "location"')
  check "no redirect naming the vault" "$([[ -n $redirect ]] && echo redirect || echo none)" none
  check "origin pull of a non-media file" "$(origin_status "$ORIGIN_SECRET" "$BASE_URL/v/$FILE.part" -I)" 404
  if [[ -n ${ROUTED_FILE:-} ]]; then
    # The app's own path (/media/...), which a Bunny failover zone requests from the box.
    check "/$ROUTED_FILE with X-Origin-Verify" "$(origin_status "$ORIGIN_SECRET" "$BASE_URL/$ROUTED_FILE" -r 0-99)" 206
    check "/media/ origin pull with p= for another file" \
      "$(origin_status "$ORIGIN_SECRET" "$BASE_URL/$ROUTED_FILE?p=$FILE" -I)" 404
  fi
fi

echo
if ((warnings > 0)); then echo "$warnings warning(s), explained above"; fi
if ((failures > 0)); then
  echo "$failures check(s) failed"
  exit 1
fi
echo "All checks passed"
