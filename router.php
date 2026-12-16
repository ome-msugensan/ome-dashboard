<?php
// Local PHP development server: expose only the same files intended for web hosting.
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if ($path === '/' || $path === '/index.html' || $path === '/api.php' || $path === '/licensure_api.php' || $path === '/infrastructure_api.php' || $path === '/kpi_api.php' || $path === '/publications_api.php' || $path === '/annual_reports_api.php' || $path === '/home_api.php' || $path === '/finance_api.php' || $path === '/organization_settings_api.php' || $path === '/change_history_api.php' || $path === '/vendor/jszip/jszip.min.js' || $path === '/ter_api.php' || preg_match('~^/(css|js|img|img/posts|img/infra)/[a-zA-Z0-9._-]+$~', $path) || preg_match('~^/vendor/pdfjs/pdf(?:\.worker)?\.min\.mjs$~', $path)) return false;
http_response_code(404);
echo 'Not found';
