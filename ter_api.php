<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__ . '/private/auth.php';
function ter_reply(int $status, array $body): void { http_response_code($status); echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
function ter_text(mixed $value, int $max): string {
    if (!is_string($value)) ter_reply(400, ['error'=>'Enter valid text.']);
    $value = trim($value);
    if ($value === '' || (function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value)) > $max) ter_reply(400, ['error'=>'Complete all text fields within their length limits.']);
    return $value;
}
function ter_semester(mixed $value): ?string {
    if (!is_string($value)) return null;
    $value = strtolower(trim(preg_replace('/\s+/', ' ', $value)));
    if (preg_match('/^(?:first|1st|1)(?: semester)?$|^semester (?:first|1st|1)$/', $value)) return 'First Semester';
    if (preg_match('/^(?:second|2nd|2)(?: semester)?$|^semester (?:second|2nd|2)$/', $value)) return 'Second Semester';
    return null;
}
try {
    $configFile = __DIR__ . '/private/config.php';
    if (!is_file($configFile)) ter_reply(503, ['error'=>'OME database is not configured.']);
    $config = require $configFile;
    $db = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']), $config['db_user'], $config['db_password'], [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES=>false]);
    $user = ome_current_user($db);
    if (!$user) ter_reply(401, ['error'=>'Please sign in.']);
    if ($user['role'] !== 'admin') ter_reply(403, ['error'=>'Administrator access is required for faculty evaluation records.']);
    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET' && $action === 'data') {
        $periods = $db->query("SELECT id, school_year, semester FROM ter_periods ORDER BY school_year DESC, CASE WHEN LOWER(semester) LIKE '%second%' OR LOWER(semester) LIKE '%2nd%' THEN 2 WHEN LOWER(semester) LIKE '%first%' OR LOWER(semester) LIKE '%1st%' THEN 1 ELSE 0 END DESC, id DESC")->fetchAll();
        $questions = $db->query('SELECT question_number, question_text FROM ter_questions ORDER BY question_number')->fetchAll();
        $records = $db->query('SELECT id, period_id, first_name, last_name, college, department, scores_json FROM ter_faculty_records ORDER BY last_name, first_name, id')->fetchAll();
        foreach ($records as &$record) { $record['scores'] = json_decode($record['scores_json'], true); unset($record['scores_json']); }
        unset($record);
        ter_reply(200, ['periods'=>$periods, 'questions'=>$questions, 'records'=>$records]);
    }
    if ($method !== 'POST') ter_reply(404, ['error'=>'Route not found.']);
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== rtrim((string) ($config['app_origin'] ?? ''), '/')) ter_reply(403, ['error'=>'Request origin is not allowed.']);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) ter_reply(415, ['error'=>'JSON required.']);
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0)>1000000) ter_reply(413, ['error'=>'Request is too large.']);
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 1000000) ter_reply(413, ['error'=>'Request is too large.']);
    $input = json_decode($raw, true);
    if (!is_array($input)) ter_reply(400, ['error'=>'Invalid request.']);
    if ($action === 'import-records') {
        $period=$input['period_id'] ?? 0; $records=$input['records'] ?? null; $newPeriod=$input['period'] ?? null;
        if (!is_int($period) || $period<0 || !is_array($records) || count($records)<1 || count($records)>500 || array_keys($records)!==range(0,count($records)-1)) ter_reply(400, ['error'=>'Select a period and between 1 and 500 records.']);
        $year=null; $semester=null;
        if ($newPeriod !== null) {
            if (!is_array($newPeriod)) ter_reply(400, ['error'=>'Invalid reporting period.']);
            $year=ter_text($newPeriod['school_year'] ?? null,20); $semester=ter_semester($newPeriod['semester'] ?? null);
            if (!preg_match('/^\d{4}-\d{4}$/',$year) || (int)substr($year,5,4)!==(int)substr($year,0,4)+1 || !$semester) ter_reply(400, ['error'=>'Enter a valid school year and semester.']);
        } elseif ($period<1) ter_reply(400, ['error'=>'Enter a reporting period.']);
        $validated=[];
        foreach ($records as $record) {
            if (!is_array($record)) ter_reply(400, ['error'=>'Invalid imported record.']);
            $values=[ter_text($record['first_name']??null,150),ter_text($record['last_name']??null,150),ter_text($record['college']??null,180),ter_text($record['department']??null,180)];
            $scores=$record['scores']??null;
            if (!is_array($scores) || count($scores)!==20 || array_keys($scores)!==range(0,19)) ter_reply(400, ['error'=>'Each imported record requires all 20 scores.']);
            foreach ($scores as $v) if ((!is_int($v)&&!is_float($v)) || !is_finite((float)$v) || $v<0 || $v>100) ter_reply(400, ['error'=>'Each imported score must be between 0 and 100.']);
            $validated[]=[...$values,json_encode($scores,JSON_THROW_ON_ERROR)];
        }
        $db->beginTransaction();
        $createdPeriod=false;
        if ($year !== null) {
            $q=$db->prepare('SELECT id, semester FROM ter_periods WHERE school_year=? FOR UPDATE'); $q->execute([$year]);
            $matches=array_values(array_filter($q->fetchAll(), static fn($row)=>ter_semester($row['semester'])===$semester));
            if (count($matches)>1) { $db->rollBack(); ter_reply(409, ['error'=>'More than one matching reporting period exists. Resolve the duplicate periods before importing.']); }
            if ($matches) { $period=(int)$matches[0]['id']; }
            else { $q=$db->prepare('INSERT INTO ter_periods (school_year, semester) VALUES (?, ?)'); $q->execute([$year,$semester]); $period=(int)$db->lastInsertId(); $createdPeriod=true; }
        } else {
            $q=$db->prepare('SELECT 1 FROM ter_periods WHERE id=? FOR UPDATE'); $q->execute([$period]);
            if (!$q->fetchColumn()) { $db->rollBack(); ter_reply(400, ['error'=>'Select an existing reporting period.']); }
        }
        $q=$db->prepare('INSERT INTO ter_faculty_records (period_id,first_name,last_name,college,department,scores_json) VALUES (?,?,?,?,?,?)');
        $saved=0; $skipped=0;
        foreach ($validated as $values) {
            try { $q->execute([$period,...$values]); $saved++; }
            catch (PDOException $e) { if ($e->getCode()==='23000' && (int)($e->errorInfo[1]??0)===1062) { $skipped++; continue; } throw $e; }
        }
        $db->commit(); ter_reply(200, ['ok'=>true,'saved'=>$saved,'skipped'=>$skipped,'period_id'=>$period,'period_created'=>$createdPeriod]);
    }
    if ($action === 'save-period') {
        $id = $input['id'] ?? 0; if (!is_int($id) || $id < 0) ter_reply(400, ['error'=>'Invalid reporting period.']);
        $year = ter_text($input['school_year'] ?? null, 20); $semester = ter_text($input['semester'] ?? null, 40);
        if (!preg_match('/^\d{4}-\d{4}$/', $year) || (int)substr($year, 5, 4) !== (int)substr($year, 0, 4) + 1) ter_reply(400, ['error'=>'Enter a school year such as 2025-2026.']);
        if ($id) { $q=$db->prepare('SELECT 1 FROM ter_periods WHERE id=?'); $q->execute([$id]); if (!$q->fetchColumn()) ter_reply(404, ['error'=>'Period no longer exists.']); $q=$db->prepare('UPDATE ter_periods SET school_year=?,semester=? WHERE id=?'); $q->execute([$year,$semester,$id]); }
        else { $q = $db->prepare('INSERT INTO ter_periods (school_year, semester) VALUES (?, ?)'); $q->execute([$year,$semester]); $id=(int)$db->lastInsertId(); }
        ter_reply(200, ['ok'=>true, 'id'=>$id]);
    }
    if ($action === 'delete-period') {
        $id=$input['id'] ?? 0; if (!is_int($id) || $id<1) ter_reply(400, ['error'=>'Invalid reporting period.']);
        $db->beginTransaction(); $q=$db->prepare('SELECT id FROM ter_periods WHERE id=? FOR UPDATE'); $q->execute([$id]);
        if (!$q->fetchColumn()) { $db->rollBack(); ter_reply(404, ['error'=>'Period no longer exists.']); }
        $q=$db->prepare('DELETE FROM ter_faculty_records WHERE period_id=?'); $q->execute([$id]);
        $q=$db->prepare('DELETE FROM ter_periods WHERE id=?'); $q->execute([$id]); $db->commit(); ter_reply(200, ['ok'=>true]);
    }
    if ($action === 'save-record') {
        $id = $input['id'] ?? 0; $period = $input['period_id'] ?? 0;
        if (!is_int($id) || $id < 0 || !is_int($period) || $period < 1) ter_reply(400, ['error'=>'Invalid record or period.']);
        $scope = $input['update_scope'] ?? 'record';
        if (!in_array($scope, ['record', 'faculty', 'matching'], true)) ter_reply(400, ['error'=>'Choose a valid update scope.']);
        $values = [ter_text($input['first_name'] ?? null,150), ter_text($input['last_name'] ?? null,150), ter_text($input['college'] ?? null,180), ter_text($input['department'] ?? null,180)];
        $scores = $input['scores'] ?? null;
        if (!is_array($scores) || count($scores)!==20 || array_keys($scores)!==range(0,19)) ter_reply(400, ['error'=>'Enter all 20 question scores.']);
        foreach ($scores as $score) if ((!is_int($score) && !is_float($score)) || !is_finite((float)$score) || $score < 0 || $score > 100) ter_reply(400, ['error'=>'Each score must be between 0 and 100.']);
        $q = $db->prepare('SELECT 1 FROM ter_periods WHERE id=?'); $q->execute([$period]); if (!$q->fetchColumn()) ter_reply(400, ['error'=>'Select an existing reporting period.']);
        if ($id) {
            $db->beginTransaction();
            $q = $db->prepare('SELECT first_name, last_name, college, department FROM ter_faculty_records WHERE id=? FOR UPDATE'); $q->execute([$id]); $original=$q->fetch();
            if (!$original) { $db->rollBack(); ter_reply(404, ['error'=>'Record no longer exists.']); }
            if ($scope === 'matching' || $scope === 'faculty') {
                $expected=$input['original_values'] ?? null;
                if (!is_array($expected) || !isset($expected['college'],$expected['department']) || !is_string($expected['college']) || !is_string($expected['department']) || $expected['college'] !== $original['college'] || $expected['department'] !== $original['department']) {
                    $db->rollBack(); ter_reply(409, ['error'=>'This record changed since you opened it. Reload and review it before updating matching records.']);
                }
                if ($scope === 'faculty' && (!isset($expected['first_name'],$expected['last_name']) || !is_string($expected['first_name']) || !is_string($expected['last_name']) || $expected['first_name'] !== $original['first_name'] || $expected['last_name'] !== $original['last_name'])) {
                    $db->rollBack(); ter_reply(409, ['error'=>'This faculty name changed since you opened the record. Reload and review it before updating other periods.']);
                }
            }
            $collegeUpdated=0; $departmentUpdated=0;
            $personFilter=$scope === 'faculty' ? ' AND BINARY first_name=BINARY ? AND BINARY last_name=BINARY ?' : '';
            if ($scope !== 'record' && $original['college'] !== $values[2]) {
                $q=$db->prepare('UPDATE ter_faculty_records SET college=? WHERE BINARY college=BINARY ? AND id<>?'.$personFilter);
                $params=[$values[2],$original['college'],$id]; if ($scope === 'faculty') array_push($params,$original['first_name'],$original['last_name']);
                $q->execute($params); $collegeUpdated=$q->rowCount();
            }
            if ($scope !== 'record' && $original['department'] !== $values[3]) {
                $q=$db->prepare('UPDATE ter_faculty_records SET department=? WHERE BINARY department=BINARY ? AND id<>?'.$personFilter);
                $params=[$values[3],$original['department'],$id]; if ($scope === 'faculty') array_push($params,$original['first_name'],$original['last_name']);
                $q->execute($params); $departmentUpdated=$q->rowCount();
            }
            $q = $db->prepare('UPDATE ter_faculty_records SET period_id=?, first_name=?, last_name=?, college=?, department=?, scores_json=? WHERE id=?'); $q->execute([$period,...$values,json_encode($scores),$id]);
            $db->commit();
            ter_reply(200, ['ok'=>true,'college_updated'=>$collegeUpdated,'department_updated'=>$departmentUpdated]);
        } else { $q = $db->prepare('INSERT INTO ter_faculty_records (period_id,first_name,last_name,college,department,scores_json) VALUES (?,?,?,?,?,?)'); $q->execute([$period,...$values,json_encode($scores)]); }
        ter_reply(200, ['ok'=>true]);
    }
    if ($action === 'delete-record') {
        $id = $input['id'] ?? 0; if (!is_int($id) || $id < 1) ter_reply(400, ['error'=>'Invalid record.']);
        $q = $db->prepare('DELETE FROM ter_faculty_records WHERE id=?'); $q->execute([$id]); if (!$q->rowCount()) ter_reply(404, ['error'=>'Record no longer exists.']);
        ter_reply(200, ['ok'=>true]);
    }
    ter_reply(404, ['error'=>'Route not found.']);
} catch (PDOException $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    error_log('TER database error: ' . $e->getMessage());
    if ($e->getCode() === '23000') ter_reply(409, ['error'=>'This record or reporting period already exists.']);
    ter_reply(503, ['error'=>'Teaching efficiency data is unavailable. Check that the TER database tables have been imported.']);
} catch (Throwable $e) { if (isset($db) && $db->inTransaction()) $db->rollBack(); error_log('TER error: ' . $e->getMessage()); ter_reply(500, ['error'=>'Unable to process the request.']); }
