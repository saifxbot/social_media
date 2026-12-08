<?php
// Copy to media-config.php ONE LEVEL ABOVE public_html, e.g.
//   /home/<user>/domains/cold1.example.com/media-config.php
// so it can never be downloaded. serve.php loads it from there.
//
// serve.php refuses to serve anything (HTTP 500, reason in the PHP error log)
// while a placeholder below is left in or a secret is too short.

return [
    // Same value as the Worker secret HOSTBRR_SIGNING_KEY (openssl rand -base64 32;
    // at least 32 characters).
    // To rotate: put the new key first and keep the old one second, deploy,
    // update the Worker secret, wait 7 hours (playback URL lifetime), then
    // remove the old key.
    'signing_keys' => [
        'replace-with-HOSTBRR_SIGNING_KEY',
    ],

    // Value of the X-Origin-Verify header that the Bunny pull zone adds to
    // origin requests (Edge Rule: Set Request Header). Empty disables it;
    // otherwise at least 24 random characters (openssl rand -hex 24).
    'bunny_origin_secret' => '',

    // "litespeed": hand the file to LiteSpeed via X-LiteSpeed-Location (production).
    // "php":       stream from PHP; only for local testing or if the internal
    //              redirect turns out not to work on the box.
    'delivery' => 'litespeed',

    // URI of the folder inside public_html that holds the videos (litespeed mode).
    // Rename public_html/vault to a random name and put it here, e.g.
    //   echo "vault-$(openssl rand -hex 16)"
    // The name is a secret: LiteSpeed Enterprise serves a just-played file from
    // this folder for a few seconds whatever .htaccess says, so only someone who
    // knows the name could fetch it. serve.php refuses names under 20 characters.
    'internal_prefix' => '/vault-REPLACE-WITH-RANDOM-NAME',

    // Filesystem path of the same folder (php mode only).
    'media_root' => __DIR__ . '/public_html/vault-REPLACE-WITH-RANDOM-NAME',

    // Refuse signed URLs that claim to be valid for longer than this. Playback URLs last 6
    // hours, and key rotation (above) waits 7 hours, so no URL may outlive that.
    'max_ttl_seconds' => 7 * 3600,
];
