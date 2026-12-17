<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__ . '/private/auth.php';

function history_send(int $status, array $data): never {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

try {
    $config = require __DIR__ . '/private/config.php';
    $db = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']),
        $config['db_user'], $config['db_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $user = ome_current_user($db);
    if (!$user) history_send(401, ['error' => 'Please sign in.']);
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') history_send(405, ['error' => 'Only viewing is available here.']);
    $module = $_GET['module'] ?? '';
    $before = $_GET['before'] ?? '';
    if (!is_string($module) || !preg_match('/^[a-z-]{0,40}$/D', $module) || !is_string($before) || !preg_match('/^[0-9]{0,20}$/D', $before)) {
        history_send(400, ['error' => 'Invalid history filter.']);
    }
    $conditions = []; $values = [];
    if ($user['role'] !== 'admin') $conditions[] = "module NOT IN ('accounts', 'dpcr')";
    if ($module !== '') { $conditions[] = 'module = ?'; $values[] = $module; }
    if ($before !== '') { $conditions[] = 'id < ?'; $values[] = $before; }
    $where = $conditions ? ' WHERE ' . implode(' AND ', $conditions) : '';
    $identity = $user['role'] === 'admin' ? ', record_ref, actor_name' : '';
    $query = $db->prepare("SELECT CAST(id AS CHAR) AS id, module, action_name, created_at$identity FROM ome_change_history$where ORDER BY ome_change_history.id DESC LIMIT 51");
    $query->execute($values);
    $rows = $query->fetchAll();
    history_send(200, ['entries' => array_slice($rows, 0, 50), 'next' => count($rows) > 50 ? $rows[49]['id'] : '']);
} catch (Throwable $error) {
    if ($error instanceof PDOException && $error->getCode() === '42S02') history_send(503, ['error' => 'Install the change history database update first.']);
    error_log('OME Change History: ' . $error->getCode());
    history_send(503, ['error' => 'Change history could not be loaded. Please try again.']);
}
