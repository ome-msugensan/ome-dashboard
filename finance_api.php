<?php
declare(strict_types=1);
// Financial Performance figures that administrators have added or corrected, one row per fiscal year.
// The pages fall back to the figures built into js/finance.js for any year without a row here.
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__ . '/private/auth.php';
require_once __DIR__ . '/private/change_history.php';

function finance_send(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function finance_year(mixed $value): int {
    if (!is_int($value) || $value < 2000 || $value > 2100) throw new InvalidArgumentException('Enter a fiscal year from 2000 to 2100.');
    return $value;
}
function finance_money(mixed $value): float {
    if ((!is_int($value) && !is_float($value)) || $value < 0 || $value > 1e13) throw new InvalidArgumentException('Amounts must be numbers from zero up.');
    return round((float) $value, 2);
}
// null means "work it out from the other figures"; a recorded difference may be negative.
function finance_optional(mixed $value): ?float {
    if ($value === null) return null;
    if ((!is_int($value) && !is_float($value)) || abs($value) > 1e13) throw new InvalidArgumentException('Amounts must be numbers.');
    return round((float) $value, 2);
}
function finance_text(mixed $value, int $max): string {
    if (!is_string($value)) return '';
    $value = trim(preg_replace('/\s+/u', ' ', $value) ?? '');
    if ((function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value)) > $max) throw new InvalidArgumentException("Text is longer than $max characters.");
    return $value;
}
function finance_clean(array $in): array {
    $lines = $in['lines'] ?? null;
    if (!is_array($lines) || count($lines) < 1 || count($lines) > 100) throw new InvalidArgumentException('Enter from 1 to 100 line items.');
    $cleanLines = [];
    foreach ($lines as $line) {
        if (!is_array($line) || count($line) !== 5) throw new InvalidArgumentException('A line item is incomplete.');
        [$category, $item, $ps, $mooe, $co] = array_values($line);
        $category = finance_text($category, 120);
        $item = finance_text($item, 400);
        if ($category === '' || $item === '') throw new InvalidArgumentException('Every line item needs a budget category and a name.');
        $cleanLines[] = [$category, $item, finance_money($ps), finance_money($mooe), finance_money($co)];
    }
    $execution = [];
    foreach (['PS', 'MOOE', 'CO'] as $class) {
        $row = $in['execution'][$class] ?? null;
        if (!is_array($row)) throw new InvalidArgumentException('Enter the budget execution figures for PS, MOOE and CO.');
        foreach (['approp', 'allot', 'oblig', 'disb'] as $key) $execution[$class][$key] = finance_money($row[$key] ?? null);
        foreach (['unreleased', 'unobligated', 'unpaid'] as $key) $execution[$class][$key] = finance_optional($row[$key] ?? null);
    }
    $totals = [];
    foreach (['ps', 'mooe', 'co', 'approp', 'allot', 'unreleased'] as $key) $totals[$key] = finance_optional($in['totals'][$key] ?? null);
    return [
        'asOf' => finance_text($in['asOf'] ?? '', 30),
        'driver' => finance_text($in['driver'] ?? '', 300),
        'source' => finance_text($in['source'] ?? '', 600),
        'balanceNote' => finance_text($in['balanceNote'] ?? '', 200),
        'recordingNote' => finance_text($in['recordingNote'] ?? '', 500),
        'lines' => $cleanLines, 'execution' => $execution, 'totals' => $totals,
    ];
}

try {
    $config = require __DIR__ . '/private/config.php';
    $db = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']),
        $config['db_user'], $config['db_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $user = ome_current_user($db);
    if (!$user) finance_send(401, ['error' => 'Please sign in to continue.']);
    $isAdmin = $user['role'] === 'admin';
    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? '';

    if ($method === 'GET' && $action === 'data') {
        $years = [];
        $installed = true;
        try {
            foreach ($db->query('SELECT fiscal_year, content, updated_at, updated_by FROM finance_years ORDER BY fiscal_year') as $row) {
                $content = json_decode($row['content'], true);
                if (!is_array($content)) continue;
                $years[(int) $row['fiscal_year']] = ['content' => $content, 'updatedAt' => $row['updated_at'], 'updatedBy' => $isAdmin ? $row['updated_by'] : null];
            }
        } catch (PDOException $e) { if ($e->getCode() !== '42S02') throw $e; $installed = false; }
        finance_send(200, ['years' => (object) $years, 'canEdit' => $isAdmin, 'installed' => $installed]);
    }

    if ($method !== 'POST') finance_send(404, ['error' => 'Route not found.']);
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== rtrim((string) ($config['app_origin'] ?? ''), '/')) finance_send(403, ['error' => 'Request origin is not allowed.']);
    if (!$isAdmin) finance_send(403, ['error' => 'OME administrator access is required.']);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) finance_send(415, ['error' => 'JSON body required.']);
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 200000) finance_send(413, ['error' => 'Request too large.']);
    $input = json_decode($raw, true);
    if (!is_array($input)) finance_send(400, ['error' => 'Invalid request.']);
    try {
        $year = finance_year($input['year'] ?? null);
        $content = $action === 'save-year' ? finance_clean(is_array($input['content'] ?? null) ? $input['content'] : []) : null;
    } catch (InvalidArgumentException $e) { finance_send(400, ['error' => $e->getMessage()]); }

    if ($action === 'save-year') {
        $db->beginTransaction();
        $db->prepare('INSERT INTO finance_years (fiscal_year, content, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE content = VALUES(content), updated_by = VALUES(updated_by)')
           ->execute([$year, json_encode($content, JSON_UNESCAPED_UNICODE), (string) ($user['full_name'] ?? '')]);
        ome_log_change($db, $user, 'finance', 'save-fiscal-year', $year);
        $db->commit();
        finance_send(200, ['ok' => true]);
    }
    if ($action === 'delete-year') {
        $db->beginTransaction();
        $statement = $db->prepare('DELETE FROM finance_years WHERE fiscal_year = ?');
        $statement->execute([$year]);
        if ($statement->rowCount() === 0) { $db->rollBack(); finance_send(404, ['error' => 'That fiscal year has no saved changes.']); }
        ome_log_change($db, $user, 'finance', 'remove-fiscal-year-changes', $year);
        $db->commit();
        finance_send(200, ['ok' => true]);
    }
    finance_send(404, ['error' => 'Route not found.']);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    if ($error instanceof PDOException && str_contains($error->getMessage(), 'ome_change_history')) finance_send(503, ['error' => 'Install the change history database update before saving changes.']);
    if ($error instanceof PDOException && $error->getCode() === '42S02') finance_send(503, ['error' => 'The finance table is not installed yet. Import db/finance_data.sql in phpMyAdmin, then try again.']);
    error_log('OME finance API: ' . $error->getMessage());
    finance_send(500, ['error' => 'The finance figures could not be loaded or saved.']);
}
