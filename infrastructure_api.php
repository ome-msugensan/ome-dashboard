<?php
declare(strict_types=1);

require_once __DIR__ . '/private/auth.php';
require_once __DIR__ . '/private/change_history.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function infra_reply(int $status, array $result): void {
    http_response_code($status);
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function infra_text($value, int $limit, string $label): string {
    if (!is_string($value)) infra_reply(422, ['error' => "Check the $label field."]);
    $text = trim($value);
    if (mb_strlen($text) > $limit) infra_reply(422, ['error' => "$label exceeds $limit characters."]);
    return $text;
}

function infra_values(array $input): array {
    $fields = [];
    foreach (['period'=>7, 'code'=>100, 'title'=>180, 'start_dates'=>500, 'end_dates'=>500,
              'fund_source'=>500, 'funding_agency'=>500, 'status'=>100, 'remarks'=>4000, 'nro_remarks'=>4000] as $key=>$limit) {
        $fields[$key] = infra_text($input[$key] ?? '', $limit, str_replace('_', ' ', $key));
    }
    if (!preg_match('/^[1-9]\d{3}-Q[1-4]$/D', $fields['period']) || $fields['title'] === '') {
        infra_reply(422, ['error'=>'Enter a project title and a valid reporting quarter.']);
    }
    foreach (['project_cost','appropriations','allotment','obligations','disbursements','target','actual','jobs_m','jobs_f'] as $key) {
        $value = $input[$key] ?? null;
        if ($value === '' || $value === null) { $fields[$key] = null; continue; }
        $integer = in_array($key, ['jobs_m','jobs_f'], true);
        if ((!is_string($value) && !is_numeric($value))
            || !preg_match($integer ? '/^\d{1,9}$/D' : '/^\d{1,13}(\.\d{1,2})?$/D', (string)$value)
            || (in_array($key, ['target','actual'], true) && (float)$value > 100)) {
            infra_reply(422, ['error'=>'Check the value for '.str_replace('_',' ',$key).'.']);
        }
        $fields[$key] = $value;
    }
    $items = $input['indicators'] ?? [];
    if (!is_array($items) || count($items) > 50) infra_reply(422, ['error'=>'Enter up to 50 output indicators.']);
    $indicators = [];
    foreach ($items as $item) {
        if (!is_array($item)) infra_reply(422, ['error'=>'Check the output indicators.']);
        $indicator = [];
        foreach (['name'=>300,'end_target'=>100,'target'=>100,'actual'=>100] as $key=>$limit) {
            $indicator[$key] = infra_text($item[$key] ?? '', $limit, 'output indicator');
        }
        if ($indicator['name'] === '') infra_reply(422, ['error'=>'Enter a name for each output indicator.']);
        $indicators[] = $indicator;
    }
    $fields['indicators'] = json_encode($indicators, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    if (strlen($fields['indicators']) > 60000) infra_reply(422, ['error'=>'Shorten the output indicator descriptions.']);
    return $fields;
}

try {
    $config = require __DIR__ . '/private/config.php';
    $db = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']),
        $config['db_user'], $config['db_password'], [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES=>false]);
    $user = ome_current_user($db);
    if (!$user) infra_reply(401, ['error'=>'Sign in to view infrastructure projects.']);
    $canEdit = $user['role'] === 'admin';
    $method = $_SERVER['REQUEST_METHOD'];
    $action = $_GET['action'] ?? '';
    if ($method === 'GET') {
        if ($action === 'trash') {
            if (!$canEdit) infra_reply(403, ['error' => 'Administrator access is required.']);
            $trash = $db->query('SELECT report_id, title, period, deleted_at FROM infrastructure_report_trash ORDER BY deleted_at DESC, report_id DESC')->fetchAll();
            infra_reply(200, ['records' => $trash]);
        }
        $rows = $db->query('SELECT * FROM infrastructure_reports ORDER BY period DESC, id')->fetchAll();
        foreach ($rows as &$row) $row['indicators'] = json_decode($row['indicators'], true, 32, JSON_THROW_ON_ERROR);
        unset($row);
        infra_reply(200, ['records'=>$rows, 'canEdit'=>$canEdit]);
    }
    if ($method !== 'POST') infra_reply(405, ['error'=>'Unsupported request.']);
    if (!$canEdit || ($_SERVER['HTTP_ORIGIN'] ?? '') !== rtrim($config['app_origin'], '/')) infra_reply(403, ['error'=>'Administrator access from the OME website is required.']);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) infra_reply(415, ['error'=>'JSON required.']);
    $raw = file_get_contents('php://input', false, null, 0, 200001);
    if (strlen($raw) > 200000) infra_reply(413, ['error'=>'This record is too large.']);
    $input = json_decode($raw, true);
    if (!is_array($input)) infra_reply(400, ['error'=>'Invalid record.']);
    $id = $input['id'] ?? 0;
    $revision = $input['revision'] ?? 0;
    if (!is_int($id) || !is_int($revision) || $id < 0 || ($id && $action !== 'restore' && $revision < 1)) infra_reply(422, ['error'=>'Invalid record reference.']);
    $db->beginTransaction();
    if ($action === 'delete' && $id > 0) {
        $query = $db->prepare('SELECT * FROM infrastructure_reports WHERE id = ? AND revision = ? FOR UPDATE');
        $query->execute([$id, $revision]);
        $record = $query->fetch();
        if (!$record) infra_reply(409, ['error' => 'The record changed. Reload the page and try again.']);
        $db->prepare('INSERT INTO infrastructure_report_trash (report_id, title, period, snapshot, deleted_at) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())')
            ->execute([$id, $record['title'], $record['period'], json_encode($record, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
        $stmt = $db->prepare('DELETE FROM infrastructure_reports WHERE id = ? AND revision = ?');
        $stmt->execute([$id, $revision]);
        $operation = 'delete-record';
    } elseif ($action === 'restore' && $id > 0) {
        $query = $db->prepare('SELECT snapshot FROM infrastructure_report_trash WHERE report_id = ? FOR UPDATE');
        $query->execute([$id]);
        $snapshot = $query->fetchColumn();
        if ($snapshot === false) infra_reply(404, ['error' => 'This record is no longer in Recently deleted.']);
        $record = json_decode($snapshot, true, 32, JSON_THROW_ON_ERROR);
        $fields = ['id', 'period', 'code', 'title', 'start_dates', 'end_dates', 'fund_source', 'funding_agency',
            'project_cost', 'appropriations', 'allotment', 'obligations', 'disbursements', 'target', 'actual',
            'indicators', 'jobs_m', 'jobs_f', 'remarks', 'status', 'nro_remarks', 'revision'];
        $record['revision']++;
        $stmt = $db->prepare('INSERT INTO infrastructure_reports (' . implode(', ', $fields) . ') VALUES (' . implode(', ', array_fill(0, count($fields), '?')) . ')');
        $stmt->execute(array_map(static fn($field) => $record[$field], $fields));
        $db->prepare('DELETE FROM infrastructure_report_trash WHERE report_id = ?')->execute([$id]);
        $operation = 'restore-record';
    } elseif ($action === 'save') {
        $fields = infra_values($input);
        $names = array_keys($fields);
        if (!$id) {
            $stmt = $db->prepare('INSERT INTO infrastructure_reports ('.implode(',', $names).') VALUES ('.implode(',', array_fill(0,count($names),'?')).')');
            $stmt->execute(array_values($fields));
            $id = (int) $db->lastInsertId();
            ome_log_change($db, $user, 'infrastructure', 'add-record', $id);
            $db->commit();
            infra_reply(201, ['id' => $id]);
        }
        $assign = implode(', ', array_map(fn($key)=>"$key = ?", $names));
        $stmt = $db->prepare("UPDATE infrastructure_reports SET $assign, revision=revision+1 WHERE id=? AND revision=?");
        $stmt->execute([...array_values($fields), $id, $revision]);
        $operation = 'edit-record';
    } else {
        infra_reply(404, ['error'=>'Unknown action.']);
    }
    if (!$stmt->rowCount()) infra_reply(409, ['error'=>'Another user updated or removed this record. Reload the page before editing it again.']);
    ome_log_change($db, $user, 'infrastructure', $operation, $id);
    $db->commit();
    infra_reply(200, ['id'=>$id]);
} catch (PDOException $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    if (($e->errorInfo[1] ?? 0) === 1146 && preg_match('/(?:ome_change_history|infrastructure_report_trash)/', $e->getMessage())) infra_reply(503, ['error' => 'Install the change history database update before saving changes.']);
    if (($e->errorInfo[1] ?? 0) === 1062) infra_reply(409, ['error'=>'This project title already has an entry for that quarter.']);
    if (($e->errorInfo[1] ?? 0) === 1146) infra_reply(503, ['error'=>'The infrastructure tables have not been installed. Import infrastructure_form2.sql in the OME database.']);
    infra_reply(503, ['error'=>'The infrastructure database is unavailable. Please try again.']);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    infra_reply(500, ['error'=>'The infrastructure report could not be processed.']);
}
