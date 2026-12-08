<?php
declare(strict_types=1);

/*
 * Signed-URL gate for the HostBrr cold tier.
 *
 *   GET|HEAD /v/<path>?exp=<unix seconds>&sig=<base64url HMAC>
 *
 * .htaccess rewrites /v/<path> to this script. A request is allowed when
 *   - sig == base64url(HMAC-SHA256(key, "/v/<path>\n<exp>")) and exp is in the future
 *     (the media Worker signs these; see media-worker/src/signing.ts), or
 *   - it carries the X-Origin-Verify header set by the Bunny pull zone's edge rule.
 *
 * The file is then handed to LiteSpeed with X-LiteSpeed-Location, so LiteSpeed
 * streams it (Range requests, sendfile) and no PHP process is held per viewer.
 */

// Never print errors: a PHP warning would show file paths, the vault folder's secret name included.
ini_set('display_errors', '0');

$config = require (getenv('MEDIA_CONFIG') ?: dirname(__DIR__) . '/media-config.php');

// Same rule as BOX_PATH_RE in media-worker/src/config.ts: segments can't start
// with ".", so "..", hidden files and empty segments are impossible.
const PATH_RE = '~^[A-Za-z0-9_-][A-Za-z0-9._-]*(?:/[A-Za-z0-9_-][A-Za-z0-9._-]*)*\z~';

const CONTENT_TYPES = [
    'mp4' => 'video/mp4',
    'm4v' => 'video/mp4',
    'mov' => 'video/quicktime',
    'webm' => 'video/webm',
    'mkv' => 'video/x-matroska',
    'mp3' => 'audio/mpeg',
    'm4a' => 'audio/mp4',
];

function fail(int $status, string $message): never
{
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo $message, "\n";
    exit;
}

function b64url(string $raw): string
{
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

/** A secret that is set, long enough to be random, and not the example's placeholder. */
function is_real_secret(mixed $value, int $minLength): bool
{
    return is_string($value) && strlen($value) >= $minLength && stripos($value, 'replace') === false;
}

/**
 * Why the config can't be used, or null when it is fine. A copied example (placeholder
 * key or folder name, both public in the repository) must refuse to serve, not fail open.
 */
function config_problem(mixed $config): ?string
{
    if (!is_array($config)) {
        return 'media-config.php must return an array';
    }
    $keys = $config['signing_keys'] ?? null;
    if (!is_array($keys) || $keys === []) {
        return 'signing_keys must list at least one key';
    }
    foreach ($keys as $key) {
        if (!is_real_secret($key, 32)) {
            return 'every signing key must be a random value of at least 32 characters';
        }
    }
    $origin = $config['bunny_origin_secret'] ?? '';
    if ($origin !== '' && !is_real_secret($origin, 24)) {
        return 'bunny_origin_secret must be empty or a random value of at least 24 characters';
    }
    if (!is_int($config['max_ttl_seconds'] ?? null) || $config['max_ttl_seconds'] <= 0) {
        return 'max_ttl_seconds must be a positive number of seconds';
    }
    $delivery = $config['delivery'] ?? 'litespeed';
    if ($delivery === 'litespeed') {
        // The vault is reachable by URL, so its name has to be a secret (see vault/.htaccess).
        $prefix = rtrim((string) ($config['internal_prefix'] ?? ''), '/');
        if (!preg_match('~^/[A-Za-z0-9_-]{20,}\z~', $prefix) || stripos($prefix, 'replace') !== false) {
            return 'internal_prefix must be "/" plus a random folder name of at least 20 characters';
        }
    } elseif ($delivery === 'php') {
        // Files are read from here; a wrong value (such as "/") must not open up the whole disk.
        $root = $config['media_root'] ?? null;
        $real = is_string($root) && stripos($root, 'replace') === false ? realpath($root) : false;
        if ($real === false || !is_dir($real) || $real === '/') {
            return 'media_root must be the existing vault folder';
        }
    } else {
        return 'delivery must be "litespeed" or "php"';
    }
    return null;
}

/**
 * The file a request names, as the client sent it. .htaccess passes it on as p, but with QSA a
 * client could add a p of its own (PHP keeps the last one) and have another file served than the
 * URL names, which a CDN would then cache under that URL. So p must be exactly the URL's path.
 */
function requested_path(): ?string
{
    $uri = parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH);
    if (!is_string($uri)) {
        return null;
    }
    if (str_starts_with($uri, '/v/')) {
        return substr($uri, 3);
    }
    return str_starts_with($uri, '/media/') ? substr($uri, 1) : null;
}

/** Where a vault file is on disk, or null when it isn't a regular file inside the vault. */
function vault_file(array $config, string $path): ?string
{
    $root = ($config['delivery'] ?? 'litespeed') === 'litespeed'
        ? realpath(rtrim((string) ($_SERVER['DOCUMENT_ROOT'] ?? ''), '/') . rtrim((string) $config['internal_prefix'], '/'))
        : realpath((string) $config['media_root']);
    $file = $root === false ? false : realpath($root . '/' . $path);
    // realpath() resolves symlinks too: nothing may lead out of the vault.
    return $file !== false && str_starts_with($file, $root . '/') && is_file($file) ? $file : null;
}

function is_authorized(array $config, string $path): bool
{
    $originSecret = (string) ($config['bunny_origin_secret'] ?? '');
    $presented = $_SERVER['HTTP_X_ORIGIN_VERIFY'] ?? null;
    if ($originSecret !== '' && is_string($presented) && hash_equals($originSecret, $presented)) {
        return true;
    }

    $exp = $_GET['exp'] ?? null;
    $sig = $_GET['sig'] ?? null;
    if (!is_string($exp) || !is_string($sig) || !preg_match('/^\d{1,12}\z/', $exp)) {
        return false;
    }
    $now = time();
    if ((int) $exp < $now || (int) $exp > $now + (int) $config['max_ttl_seconds']) {
        return false;
    }
    $message = "/v/{$path}\n{$exp}";
    foreach ($config['signing_keys'] as $key) {
        if ($key !== '' && hash_equals(b64url(hash_hmac('sha256', $message, $key, true)), $sig)) {
            return true;
        }
    }
    return false;
}

/**
 * Parse a single "bytes=" range. Returns [start, end] (inclusive), null to
 * serve the whole file (no/ignored header), or false for 416.
 */
function parse_range(mixed $header, int $size): array|false|null
{
    if (!is_string($header) || !preg_match('/^bytes=(\d*)-(\d*)$/', trim($header), $m)) {
        return null;
    }
    [, $from, $to] = $m;
    if ($from === '' && $to === '') {
        return null;
    }
    if ($from === '') {
        $suffix = (int) $to;
        if ($suffix === 0 || $size === 0) {
            return false;
        }
        return [max(0, $size - $suffix), $size - 1];
    }
    $start = (int) $from;
    if ($to !== '' && (int) $to < $start) {
        return null;
    }
    if ($start >= $size) {
        return false;
    }
    return [$start, $to === '' ? $size - 1 : min((int) $to, $size - 1)];
}

/** Fallback when X-LiteSpeed-Location isn't available: stream from PHP with Range support. */
function stream_file(string $file, string $type, bool $headOnly): never
{
    if (!is_file($file) || !is_readable($file)) {
        fail(404, 'not found');
    }
    $size = (int) filesize($file);
    $range = parse_range($_SERVER['HTTP_RANGE'] ?? null, $size);

    header('Content-Type: ' . $type);
    header('Accept-Ranges: bytes');
    header('Last-Modified: ' . gmdate('D, d M Y H:i:s', (int) filemtime($file)) . ' GMT');
    header('Cache-Control: private, max-age=3600');

    if ($range === false) {
        http_response_code(416);
        header("Content-Range: bytes */{$size}");
        exit;
    }
    [$start, $end] = $range ?? [0, $size - 1];
    if ($range !== null) {
        http_response_code(206);
        header("Content-Range: bytes {$start}-{$end}/{$size}");
    }
    $length = $end - $start + 1;
    header('Content-Length: ' . $length);
    if ($headOnly || $length <= 0) {
        exit;
    }

    set_time_limit(0);
    while (ob_get_level() > 0) {
        ob_end_clean();
    }
    $fh = fopen($file, 'rb');
    if ($fh === false) {
        exit;
    }
    fseek($fh, $start);
    $remaining = $length;
    while ($remaining > 0 && !connection_aborted()) {
        $chunk = fread($fh, min(1 << 20, $remaining));
        if ($chunk === false || $chunk === '') {
            break;
        }
        echo $chunk;
        flush();
        $remaining -= strlen($chunk);
    }
    fclose($fh);
    exit;
}

$problem = config_problem($config);
if ($problem !== null) {
    error_log("media gate: {$problem}");
    fail(500, 'media gate is not configured');
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    fail(405, 'method not allowed');
}

$path = $_GET['p'] ?? '';
if (!is_string($path) || strlen($path) > 512 || !preg_match(PATH_RE, $path) || requested_path() !== $path) {
    fail(404, 'not found');
}
// Media files only: never a folder (LiteSpeed would redirect to it, naming the vault) or a
// file of another kind (a half-uploaded .part, a script).
$type = CONTENT_TYPES[strtolower(pathinfo($path, PATHINFO_EXTENSION))] ?? null;
if ($type === null) {
    fail(404, 'not found');
}
if (!is_authorized($config, $path)) {
    fail(403, 'forbidden');
}
$file = vault_file($config, $path);
if ($file === null) {
    fail(404, 'not found');
}
header('X-Robots-Tag: noindex');
header('X-Content-Type-Options: nosniff');

if (($config['delivery'] ?? 'litespeed') === 'litespeed') {
    // Only LiteSpeed acts on this header; anywhere else it would just reveal the vault's name.
    if (stripos((string) ($_SERVER['SERVER_SOFTWARE'] ?? ''), 'litespeed') === false) {
        error_log('media gate: delivery is "litespeed" but the server is not LiteSpeed; use "php"');
        fail(500, 'media gate is not configured');
    }
    // LiteSpeed Enterprise keeps this script's Content-Type (PHP's default is text/html).
    header('Content-Type: ' . $type);
    header('X-LiteSpeed-Location: ' . rtrim((string) $config['internal_prefix'], '/') . '/' . $path);
    exit;
}

stream_file($file, $type, $method === 'HEAD');
