<?php
declare(strict_types=1);

// University KPI Monitoring shares OME's account session and database, but has
// its own tables and endpoints, separate from survey and licensure records.
date_default_timezone_set('UTC');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__ . '/private/auth.php';
require_once __DIR__ . '/private/change_history.php';

final class KpiError extends RuntimeException {
    public function __construct(int $status, string $message) { parent::__construct($message, $status); }
}
function kpi_fail(int $status, string $message): void { throw new KpiError($status, $message); }
function kpi_send(int $status, array $data): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    exit;
}
function kpi_offices(PDO $db): array {
    $form = json_decode(file_get_contents(__DIR__ . '/private/form.json'), true);
    $names = [];
    foreach ($form['form']['structure'] ?? [] as $entry) {
        $names[] = $entry['office'];
        foreach ($entry['units'] as $unit) {
            $names[] = $unit . ' — ' . $entry['office'];
        }
    }
    try {
        $directory = $db->query("SELECT name FROM ome_colleges WHERE active = 1
            UNION SELECT CONCAT(d.name, ' — ', c.name) FROM ome_departments d
            JOIN ome_colleges c ON c.id = d.college_id WHERE c.active = 1 AND d.active = 1");
        $names = array_merge($names, $directory->fetchAll(PDO::FETCH_COLUMN));
    } catch (PDOException $e) {
        if ($e->getCode() !== '42S02') throw $e;
    }
    sort($names, SORT_NATURAL | SORT_FLAG_CASE);
    return array_values(array_unique($names));
}

function kpi_has_column(PDO $db, string $table, string $column): bool {
    // Table names are internal constants at every call site.
    $query = $db->prepare("SHOW COLUMNS FROM $table WHERE Field = ?");
    $query->execute([$column]);
    return (bool) $query->fetch();
}

function kpi_clean_offices(mixed $value): array {
    if (!is_array($value) || !array_is_list($value)) kpi_fail(400, 'Choose a list of data source offices');
    $offices = [];
    $seen = [];
    foreach ($value as $office) {
        $office = trim(preg_replace('/\s+/u', ' ', kpi_text($office, 600)));
        if ($office === '') continue;
        $key = function_exists('mb_strtolower') ? mb_strtolower($office, 'UTF-8') : strtolower($office);
        if (isset($seen[$key])) continue;
        $seen[$key] = true;
        $offices[] = $office;
    }
    return $offices;
}

function kpi_resolve_offices(array $indicator, array $previous = []): array {
    if ($indicator['source_offices'] !== null) {
        $offices = json_decode($indicator['source_offices'], true);
        if (!is_array($offices) || !array_is_list($offices)) kpi_fail(503, 'Saved KPI office assignments could not be read');
        return kpi_clean_offices($offices);
    }
    // An explicitly cleared single-office assignment takes precedence over yearly history.
    if ($indicator['source_office'] !== null) return kpi_clean_offices([$indicator['source_office']]);
    return kpi_clean_offices($previous);
}

function kpi_install_offices_column(PDO $db): void {
    if (kpi_has_column($db, 'university_kpi_indicators', 'source_offices')) return;
    // NULL defers to earlier assignments. A JSON empty list explicitly clears all offices.
    try {
        $db->exec('ALTER TABLE university_kpi_indicators ADD COLUMN source_offices TEXT NULL');
    } catch (PDOException $e) {
        if (($e->errorInfo[1] ?? 0) !== 1060) kpi_fail(503, 'Could not add the KPI offices field. Check database ALTER permission.');
    }
}

function kpi_body(): array {
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) kpi_fail(415, 'JSON body required');
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 30000) kpi_fail(413, 'Request too large');
    $raw = file_get_contents(PHP_SAPI === 'cli' ? 'php://stdin' : 'php://input');
    if ($raw === false || strlen($raw) > 30000) kpi_fail(413, 'Request too large');
    try { $value = json_decode($raw, false, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException) { kpi_fail(400, 'Invalid JSON'); }
    if (!is_object($value)) kpi_fail(400, 'JSON object required');
    return (array) $value;
}
function kpi_text(mixed $value, int $max): string {
    if (!is_string($value)) kpi_fail(400, 'Invalid text field');
    $value = trim($value);
    $length = function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
    if ($length > $max) kpi_fail(400, 'Text exceeds the allowed length');
    return $value;
}
function kpi_id(mixed $value, int $minimum = 0): int {
    if (!is_int($value) || $value < $minimum) kpi_fail(400, 'Invalid record identifier');
    return $value;
}

try {
    $configFile = __DIR__ . '/private/config.php';
    if (!is_file($configFile)) kpi_fail(503, 'OME database is not configured');
    $config = require $configFile;
    if (!is_array($config)) kpi_fail(503, 'OME database configuration is invalid');
    $db = new PDO(
        sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']),
        $config['db_user'], $config['db_password'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]
    );
    $db->exec("SET time_zone = '+00:00'");
    $user = ome_current_user($db);
    if ($user === null) kpi_fail(401, 'Please sign in to continue');
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $action = $_GET['action'] ?? '';

    if ($method === 'GET' && $action === 'data') {
        $directions = $db->query('SELECT direction_id, direction_number, title FROM university_kpi_directions ORDER BY direction_number')->fetchAll();
        $indicatorOfficeField = kpi_has_column($db, 'university_kpi_indicators', 'source_office') ? 'source_office' : 'NULL AS source_office';
        $officesField = kpi_has_column($db, 'university_kpi_indicators', 'source_offices') ? 'source_offices' : 'NULL AS source_offices';
        $indicators = $db->query('SELECT indicator_id, direction_id, ' . $indicatorOfficeField . ', ' . $officesField . ', indicator_name, baseline_2025, baseline_note, remarks, sort_order, updated_at, target_2026, actual_2026, actual_as_of, target_2027, target_2028, target_2029, target_2030 FROM university_kpi_indicators ORDER BY direction_id, sort_order, indicator_id')->fetchAll();
        $officeField = kpi_has_column($db, 'university_kpi_yearly', 'source_office') ? 'source_office' : "'' AS source_office";
        $years = $db->query('SELECT indicator_id, report_year, ' . $officeField . ', target_value, actual_value, actual_as_of, year_note, updated_at FROM university_kpi_yearly ORDER BY report_year, indicator_id')->fetchAll();
        // Keep source targets visible if the annual table was created before its copy statements ran.
        // An existing annual row, even one intentionally cleared, always takes precedence.
        $existingYears = [];
        $legacyOffices = [];
        foreach ($years as &$row) {
            $existingYears[$row['indicator_id'] . ':' . $row['report_year']] = true;
            $office = trim((string) $row['source_office']);
            if ($office !== '') $legacyOffices[$row['indicator_id']][$office] = true;
            unset($row['source_office']);
        }
        unset($row);
        foreach ($indicators as &$indicator) {
            $previous = array_keys($legacyOffices[$indicator['indicator_id']] ?? []);
            $indicator['source_offices'] = kpi_resolve_offices($indicator, $previous);
            // Keep older cached dashboards readable while the new editor uses the list.
            $indicator['source_office'] = $indicator['source_offices'][0] ?? '';
            $indicator['source_office_conflicts'] = [];
            foreach (range(2026, 2030) as $year) {
                $key = $indicator['indicator_id'] . ':' . $year;
                if (!isset($existingYears[$key])) {
                    $years[] = [
                        'indicator_id' => $indicator['indicator_id'],
                        'report_year' => $year,
                        'target_value' => $indicator['target_' . $year],
                        'actual_value' => $year === 2026 ? $indicator['actual_2026'] : '',
                        'actual_as_of' => $year === 2026 ? $indicator['actual_as_of'] : '',
                        'year_note' => '',
                        'updated_at' => null
                    ];
                }
                unset($indicator['target_' . $year]);
            }
            unset($indicator['actual_2026'], $indicator['actual_as_of']);
        }
        unset($indicator);
        $offices = kpi_offices($db);
        $officeDomains = [];
        foreach ($offices as $name) {
            if (str_contains($name, ' — ')) {
                [, $domain] = explode(' — ', $name, 2);
                $officeDomains[$domain] = true;
            } else {
                $officeDomains[$name] = true;
            }
        }
        kpi_send(200, ['directions' => $directions, 'indicators' => $indicators, 'years' => $years, 'offices' => $user['role'] === 'admin' ? $offices : [], 'office_domains' => array_keys($officeDomains), 'canEdit' => $user['role'] === 'admin']);
    }
    if ($method !== 'POST') kpi_fail(404, 'KPI route not found');
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== rtrim((string) ($config['app_origin'] ?? ''), '/')) kpi_fail(403, 'Request origin is not allowed');
    if ($user['role'] !== 'admin') kpi_fail(403, 'OME administrator access is required');
    $input = kpi_body();

    if ($action === 'save-direction') {
        $id = kpi_id($input['direction_id'] ?? null, 1);
        $title = kpi_text($input['title'] ?? null, 255);
        if ($title === '') kpi_fail(400, 'Enter a strategic direction title');
        $db->beginTransaction();
        $q = $db->prepare('UPDATE university_kpi_directions SET title = ? WHERE direction_id = ?');
        $q->execute([$title, $id]);
        $exists = $db->prepare('SELECT 1 FROM university_kpi_directions WHERE direction_id = ?');
        $exists->execute([$id]);
        if (!$exists->fetchColumn()) kpi_fail(404, 'Strategic direction not found');
        ome_log_change($db, $user, 'university-kpi', 'edit-direction', $id);
        $db->commit();
        kpi_send(200, ['ok' => true, 'direction_id' => $id]);
    }

    if ($action === 'save-indicator') {
        $id = kpi_id($input['indicator_id'] ?? 0);
        $directionId = kpi_id($input['direction_id'] ?? null, 1);
        $exists = $db->prepare('SELECT 1 FROM university_kpi_directions WHERE direction_id = ?');
        $exists->execute([$directionId]);
        if (!$exists->fetchColumn()) kpi_fail(404, 'Strategic direction not found');
        $fields = [
            'indicator_name' => 255, 'baseline_2025' => 1000,
            'baseline_note' => 3000, 'remarks' => 5000
        ];
        $values = [];
        foreach ($fields as $field => $max) $values[$field] = kpi_text($input[$field] ?? '', $max);
        if ($values['indicator_name'] === '') kpi_fail(400, 'Enter a KPI name');
        $sortOrder = kpi_id($input['sort_order'] ?? 0);
        $legacyOffice = null;
        if (array_key_exists('source_offices', $input) || array_key_exists('source_office', $input)) {
            $offices = array_key_exists('source_offices', $input)
                ? kpi_clean_offices($input['source_offices'])
                : kpi_clean_offices([$legacyOffice = kpi_text($input['source_office'], 600)]);
            $values['source_offices'] = json_encode($offices, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            // DDL must run before the transaction because MySQL commits it implicitly.
            kpi_install_offices_column($db);
        }
        $columns = array_keys($values);
        $db->beginTransaction();
        $operation = $id ? 'edit-indicator' : 'add-indicator';
        if ($id > 0) {
            $legacyField = kpi_has_column($db, 'university_kpi_indicators', 'source_office') ? 'source_office' : 'NULL AS source_office';
            $select = $legacyOffice === null ? 'indicator_id' : 'indicator_id, source_offices, ' . $legacyField;
            $q = $db->prepare("SELECT $select FROM university_kpi_indicators WHERE indicator_id = ? FOR UPDATE");
            $q->execute([$id]);
            $current = $q->fetch();
            if (!$current) kpi_fail(404, 'KPI record not found');
            if ($legacyOffice !== null) {
                $previous = [];
                if (kpi_has_column($db, 'university_kpi_yearly', 'source_office')) {
                    $q = $db->prepare('SELECT source_office FROM university_kpi_yearly WHERE indicator_id = ? ORDER BY report_year');
                    $q->execute([$id]);
                    $previous = $q->fetchAll(PDO::FETCH_COLUMN);
                }
                $currentOffices = kpi_resolve_offices($current, $previous);
                if (count($currentOffices) > 1) {
                    if (($offices[0] ?? '') !== $currentOffices[0]) kpi_fail(409, 'This KPI has multiple offices. Refresh the page to edit all assignments.');
                    $values['source_offices'] = json_encode($currentOffices, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
                }
            }
            $set = implode(', ', array_map(static fn($name) => "$name = ?", $columns));
            $q = $db->prepare("UPDATE university_kpi_indicators SET direction_id = ?, $set, sort_order = ?, updated_by = ? WHERE indicator_id = ?");
            $q->execute([$directionId, ...array_values($values), $sortOrder, (int) $user['id'], $id]);
        } else {
            // Retain blank legacy columns for compatibility with the original KPI table.
            // Year-specific values live in university_kpi_yearly from this version on.
            $legacyColumns = ['target_2026', 'actual_2026', 'actual_as_of', 'target_2027', 'target_2028', 'target_2029', 'target_2030'];
            $names = implode(', ', array_merge($columns, $legacyColumns));
            $placeholders = implode(', ', array_fill(0, count($columns) + count($legacyColumns), '?'));
            $q = $db->prepare("INSERT INTO university_kpi_indicators (direction_id, $names, sort_order, updated_by) VALUES (?, $placeholders, ?, ?)");
            $q->execute([$directionId, ...array_values($values), ...array_fill(0, count($legacyColumns), ''), $sortOrder, (int) $user['id']]);
            $id = (int) $db->lastInsertId();
        }
        ome_log_change($db, $user, 'university-kpi', $operation, $id);
        $db->commit();
        kpi_send(200, ['ok' => true, 'indicator_id' => $id]);
    }
    if ($action === 'save-year') {
        $id = kpi_id($input['indicator_id'] ?? null, 1);
        $year = kpi_id($input['report_year'] ?? null, 2026);
        if ($year > 2100) kpi_fail(400, 'Reporting year must be 2100 or earlier');
        $target = kpi_text($input['target_value'] ?? null, 500);
        $actual = kpi_text($input['actual_value'] ?? null, 1000);
        $asOf = kpi_text($input['actual_as_of'] ?? null, 150);
        $note = kpi_text($input['year_note'] ?? null, 5000);
        $q = $db->prepare('SELECT 1 FROM university_kpi_indicators WHERE indicator_id = ?');
        $q->execute([$id]);
        if (!$q->fetchColumn()) kpi_fail(404, 'KPI record not found');
        $db->beginTransaction();
        try {
            $q = $db->prepare('INSERT INTO university_kpi_yearly (indicator_id, report_year, target_value, actual_value, actual_as_of, year_note, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE target_value = VALUES(target_value), actual_value = VALUES(actual_value), actual_as_of = VALUES(actual_as_of), year_note = VALUES(year_note), updated_by = VALUES(updated_by)');
            $q->execute([$id, $year, $target, $actual, $asOf, $note, (int) $user['id']]);
            if ($year >= 2026 && $year <= 2030) {
                $targetColumn = 'target_' . $year;
                $legacy = $year === 2026
                    ? "UPDATE university_kpi_indicators SET $targetColumn = ?, actual_2026 = ?, actual_as_of = ? WHERE indicator_id = ?"
                    : "UPDATE university_kpi_indicators SET $targetColumn = ? WHERE indicator_id = ?";
                $q = $db->prepare($legacy);
                $q->execute($year === 2026 ? [$target, $actual, $asOf, $id] : [$target, $id]);
            }
            ome_log_change($db, $user, 'university-kpi', 'save-year', $id . ' / ' . $year);
            $db->commit();
        } catch (Throwable $e) {
            $db->rollBack();
            throw $e;
        }
        kpi_send(200, ['ok' => true, 'indicator_id' => $id, 'report_year' => $year]);
    }
    kpi_fail(404, 'KPI route not found');
} catch (KpiError $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    kpi_send($e->getCode(), ['error' => $e->getMessage()]);
} catch (PDOException $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    if ($e->getCode() === '42S02' && str_contains($e->getMessage(), 'ome_change_history')) kpi_send(503, ['error' => 'Install the change history database update before saving changes.']);
    error_log('OME KPI database error: ' . $e->getMessage());
    if ($e->getCode() === '42S02') {
        $file = str_contains($e->getMessage(), 'university_kpi_yearly')
            ? 'db/university_kpi_yearly_migration.sql'
            : 'db/university_kpi_schema.sql';
        kpi_send(503, ['error' => 'University KPI tables are not installed. Import ' . $file . ' into the OME database.']);
    }
    kpi_send(500, ['error' => 'Database error']);
} catch (Throwable $e) {
    error_log('OME KPI API error: ' . $e->getMessage());
    kpi_send(500, ['error' => 'Server error']);
}
