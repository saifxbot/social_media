<?php
// Local stand-in for public_html/.htaccess when testing with PHP's built-in server:
//   MEDIA_CONFIG=/path/to/media-config.php php -S 127.0.0.1:8081 dev-router.php
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
if (str_starts_with($uri, '/v/')) {
    $_GET['p'] = substr($uri, 3);
    require __DIR__ . '/public_html/serve.php';
    return true;
}
http_response_code(404);
return true;
