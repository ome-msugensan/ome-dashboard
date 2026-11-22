<?php
declare(strict_types=1);
// Homepage highlight figures and Facebook posts.
// Anyone may read them (they are summary numbers only); only OME administrators may change them.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__ . '/private/auth.php';
require_once __DIR__ . '/private/home_dashboard_summary.php';
require_once __DIR__ . '/private/change_history.php';

function home_send(int $status, array $data): void { http_response_code($status); echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function home_num(mixed $v, float $min, float $max, int $decimals = 2): float {
    if (!is_int($v) && !is_float($v)) throw new InvalidArgumentException('Enter numbers only.');
    if ($v < $min || $v > $max) throw new InvalidArgumentException('A number is outside the allowed range.');
    return round((float) $v, $decimals);
}
function home_int(mixed $v, int $max = 100000000): int { return (int) home_num($v, 0, $max, 0); }
function home_str(mixed $v, int $max): string {
    if (!is_string($v)) throw new InvalidArgumentException('Enter text where text is expected.');
    $v = trim(preg_replace('/\s+/u', ' ', $v));
    if ((function_exists('mb_strlen') ? mb_strlen($v, 'UTF-8') : strlen($v)) > $max) throw new InvalidArgumentException("Text is longer than $max characters.");
    return $v;
}
function home_series(mixed $rows, int $limit): array {
    if (!is_array($rows) || count($rows) > $limit) throw new InvalidArgumentException("Use at most $limit yearly values.");
    $out = [];
    foreach ($rows as $row) {
        if (!is_array($row)) throw new InvalidArgumentException('Invalid yearly value.');
        $label = home_str($row['label'] ?? '', 12);
        if ($label === '') throw new InvalidArgumentException('Every yearly value needs a year.');
        $out[] = ['label' => $label, 'value' => home_num($row['value'] ?? null, 0, 100000000)];
    }
    return $out;
}
function home_clean(array $in): array {
    $s = $in['surveys'] ?? []; $t = $in['ter'] ?? []; $l = $in['licensure'] ?? []; $k = $in['kpi'] ?? [];
    $f = $in['finance'] ?? []; $p = $in['publications'] ?? []; $a = $in['annual'] ?? [];
    $posts = $in['posts'] ?? [];
    if (!is_array($posts) || count($posts) > 6) throw new InvalidArgumentException('Show at most 6 posts.');
    $cleanPosts = [];
    foreach ($posts as $post) {
        if (!is_array($post)) throw new InvalidArgumentException('Invalid post.');
        $href = is_string($post['href'] ?? null) ? trim($post['href']) : '';
        if (strlen($href) > 600 || !preg_match('#^https://(www\.)?facebook\.com/[A-Za-z0-9_./?=&%\-]+$#D', $href)) throw new InvalidArgumentException('Each post needs a public Facebook post link.');
        $image = is_string($post['image'] ?? null) ? trim($post['image']) : '';
        if ($image !== '' && !preg_match('#^img/posts/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$#D', $image)) throw new InvalidArgumentException('Invalid post picture.');
        $cleanPosts[] = ['title' => home_str($post['title'] ?? '', 100), 'desc' => home_str($post['desc'] ?? '', 200), 'image' => $image, 'href' => $href];
    }
    return [
        'asOf' => home_str($in['asOf'] ?? '', 40),
        'surveys' => ['score' => home_num($s['score'] ?? null, 0, 100), 'label' => home_str($s['label'] ?? '', 40), 'mean' => home_num($s['mean'] ?? null, 0, 5)],
        'ter' => ['score' => home_num($t['score'] ?? null, 0, 100), 'records' => home_int($t['records'] ?? null)],
        'licensure' => ['programs' => home_int($l['programs'] ?? null), 'periods' => home_int($l['periods'] ?? null), 'firstTakers' => home_int($l['firstTakers'] ?? null), 'firstPassers' => home_int($l['firstPassers'] ?? null), 'overallTakers' => home_int($l['overallTakers'] ?? null), 'overallPassers' => home_int($l['overallPassers'] ?? null)],
        'kpi' => ['directions' => home_int($k['directions'] ?? null), 'kpis' => home_int($k['kpis'] ?? null), 'actuals' => home_int($k['actuals'] ?? null)],
        'finance' => ['headline' => home_str($f['headline'] ?? '', 120), 'low' => home_num($f['low'] ?? null, 0, 100), 'high' => home_num($f['high'] ?? null, 0, 100), 'series' => home_series($f['series'] ?? [], 12)],
        'publications' => ['publications' => home_int($p['publications'] ?? null), 'authors' => home_int($p['authors'] ?? null), 'departments' => home_int($p['departments'] ?? null), 'series' => home_series($p['series'] ?? [], 12)],
        'annual' => ['note' => home_str($a['note'] ?? '', 120)],
        'posts' => $cleanPosts,
    ];
}

try {
    $config = require __DIR__ . '/private/config.php';
    $db = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']), $config['db_user'], $config['db_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    $user = null;
    try { $user = ome_current_user($db); } catch (Throwable $ignored) { $user = null; }
    $isAdmin = ($user['role'] ?? null) === 'admin';

    if ($method === 'GET' && $action === 'data') {
        try { $row = $db->query('SELECT content, updated_at FROM home_highlights WHERE id = 1')->fetch(); }
        catch (PDOException $e) { if ($e->getCode() !== '42S02') throw $e; $row = false; } // table not installed yet: the homepage shows its original values
        $content = $row ? json_decode($row['content'], true) : null;
        home_send(200, ['content' => is_array($content) ? $content : null, 'updatedAt' => $row['updated_at'] ?? null, 'canEdit' => $isAdmin, 'summary' => $user ? home_dashboard_summary($db, $isAdmin) : []]);
    }
    if ($method !== 'POST') home_send(404, ['error' => 'Route not found.']);
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== rtrim((string) ($config['app_origin'] ?? ''), '/')) home_send(403, ['error' => 'Request origin is not allowed.']);
    if (!$isAdmin) home_send(403, ['error' => 'OME administrator access is required.']);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) home_send(415, ['error' => 'JSON body required.']);

    if ($action === 'reset') {
        $db->beginTransaction();
        $db->exec('DELETE FROM home_highlights WHERE id = 1');
        ome_log_change($db, $user, 'homepage', 'reset-highlights');
        $db->commit();
        home_send(200, ['ok' => true]);
    }
    if ($action !== 'save') home_send(404, ['error' => 'Route not found.']);
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 30000) home_send(413, ['error' => 'Request too large.']);
    $input = json_decode($raw, true);
    if (!is_array($input) || !is_array($input['content'] ?? null)) home_send(400, ['error' => 'Invalid request.']);
    try { $clean = home_clean($input['content']); }
    catch (InvalidArgumentException $e) { home_send(400, ['error' => $e->getMessage()]); }
    $db->beginTransaction();
    $db->prepare('INSERT INTO home_highlights (id, content, updated_by) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE content = VALUES(content), updated_by = VALUES(updated_by)')
       ->execute([json_encode($clean, JSON_UNESCAPED_UNICODE), (string) ($user['email'] ?? '')]);
    ome_log_change($db, $user, 'homepage', 'edit-highlights');
    $db->commit();
    home_send(200, ['ok' => true, 'content' => $clean]);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    if ($error instanceof PDOException && str_contains($error->getMessage(), 'ome_change_history')) home_send(503, ['error' => 'Install the change history database update before saving changes.']);
    if ($error instanceof PDOException && $error->getCode() === '42S02') home_send(500, ['error' => 'The homepage table is not installed yet. Import db/home_highlights.sql in phpMyAdmin, then try again.']);
    error_log('Home highlights: ' . $error->getMessage());
    home_send(500, ['error' => 'The homepage figures could not be loaded.']);
}
