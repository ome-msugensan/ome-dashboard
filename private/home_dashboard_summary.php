<?php
declare(strict_types=1);

require_once __DIR__ . '/organization_directory.php';

function home_surveys(PDO $db): array {
    $responses = $rated = $sum = 0;
    $from = $to = '';
    foreach ($db->query('SELECT sqd, COUNT(*) AS total, MIN(response_date) AS starts, MAX(response_date) AS ends FROM responses GROUP BY sqd') as $row) {
        $count = (int) $row['total'];
        $responses += $count;
        $from = $from === '' ? $row['starts'] : min($from, $row['starts']);
        $to = max($to, $row['ends']);
        foreach (str_split(substr($row['sqd'], 1)) as $rating) {
            if ((int) $rating === 0) continue;
            $rated += $count;
            $sum += (int) $rating * $count;
        }
    }
    $settings = json_decode($db->query('SELECT settings_json FROM site_settings WHERE singleton = 1')->fetchColumn() ?: '{}', true);
    $bands = $settings['bands'] ?? [
        ['min' => 4.21, 'label' => 'Outstanding'], ['min' => 3.41, 'label' => 'Very Satisfactory'],
        ['min' => 2.61, 'label' => 'Satisfactory'], ['min' => 1.81, 'label' => 'Fair'], ['min' => 1, 'label' => 'Poor']
    ];
    $mean = $rated ? $sum / $rated : null;
    $label = $mean === null ? 'No data' : ($bands[count($bands) - 1]['label'] ?? '');
    $usesMean = !array_filter($bands, static fn($band) => $band['min'] > 5);
    if ($mean !== null) {
        $value = $usesMean ? round($mean, 2) : $mean * 20;
        foreach ($bands as $band) {
            if ($value >= $band['min']) { $label = $band['label']; break; }
        }
    }
    return ['score' => $mean === null ? null : round($mean * 20, 2), 'mean' => $mean === null ? null : round($mean, 2),
        'label' => $label, 'from' => $from, 'to' => $to, 'responses' => $responses];
}

function home_teaching(PDO $db): array {
    $period = $db->query("SELECT id, school_year, semester FROM ter_periods ORDER BY school_year DESC,
        CASE WHEN LOWER(semester) LIKE '%second%' OR LOWER(semester) LIKE '%2nd%' THEN 2
             WHEN LOWER(semester) LIKE '%first%' OR LOWER(semester) LIKE '%1st%' THEN 1 ELSE 0 END DESC, id DESC LIMIT 1")->fetch();
    if (!$period) return ['score' => null, 'records' => 0, 'period' => 'No reporting period'];
    $statement = $db->prepare('SELECT scores_json FROM ter_faculty_records WHERE period_id = ?');
    $statement->execute([$period['id']]);
    $sum = $records = 0;
    while (($raw = $statement->fetchColumn()) !== false) {
        $scores = json_decode($raw, true);
        $sum += $scores ? array_sum($scores) / count($scores) : 0;
        $records++;
    }
    return ['score' => $records ? round($sum / $records, 2) : null, 'records' => $records,
        'period' => $period['semester'] . ' · SY ' . $period['school_year'], 'periodId' => (string) $period['id']];
}

function home_licensure(PDO $db): array {
    $value = $db->query("SELECT COUNT(DISTINCT p.program_id) AS programs, COUNT(DISTINCT e.period_id) AS periods,
        COALESCE(SUM(CASE WHEN r.taker_type = 'First' THEN r.takers END),0) AS firstTakers,
        COALESCE(SUM(CASE WHEN r.taker_type = 'First' THEN r.passers END),0) AS firstPassers,
        COALESCE(SUM(CASE WHEN r.taker_type = 'Overall' THEN r.takers END),0) AS overallTakers,
        COALESCE(SUM(CASE WHEN r.taker_type = 'Overall' THEN r.passers END),0) AS overallPassers,
        COALESCE(SUM(r.taker_type = 'First'),0) AS firstPeriods, COALESCE(SUM(r.taker_type = 'Overall'),0) AS overallPeriods
        FROM licensure_exam_periods e JOIN licensure_programs p ON p.program_id = e.program_id AND p.status = 'Active'
        LEFT JOIN licensure_results r ON r.period_id = e.period_id AND r.group_type = 'MSU' AND r.passers IS NOT NULL AND r.takers IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM licensure_results earlier WHERE earlier.period_id = r.period_id AND earlier.group_type = r.group_type
            AND earlier.taker_type = r.taker_type AND earlier.result_id < r.result_id)")->fetch();
    return array_map('intval', $value);
}

function home_publications(PDO $db): array {
    $directory = ome_organization_directory($db);
    $titles = $authors = $departments = $years = [];
    $lower = static fn(string $value): string => mb_strtolower(trim($value), 'UTF-8');
    foreach ($db->query('SELECT publication_title, publication_date, publication_venue, school, author_name, college, department FROM scopus_publications WHERE is_unpublished = 0') as $row) {
        if (!ome_organization_is_gsc($row['school']) || trim($row['publication_title']) === '') continue;
        $key = json_encode(array_map($lower, [$row['publication_title'], $row['publication_date'], $row['publication_venue']]), JSON_THROW_ON_ERROR);
        $titles[$key] = true;
        if (($name = $lower($row['author_name'])) !== '') $authors[$name] = true;
        [$college, $department] = array_map($lower, ome_organization_names($directory, $row['college'], $row['department']));
        if ($college !== '' && $department !== '') $departments[$college . "\0" . $department] = true;
        preg_match_all('/\b[12][0-9]{3}\b/', $row['publication_date'], $matches);
        $identified = array_values(array_unique($matches[0]));
        if (count($identified) === 1) $years[$identified[0]][$key] = true;
    }
    ksort($years);
    $series = [];
    foreach ($years as $year => $unique) $series[] = ['label' => (string) $year, 'value' => count($unique)];
    return ['publications' => count($titles), 'authors' => count($authors), 'departments' => count($departments), 'series' => array_slice($series, -8)];
}

function home_dashboard_summary(PDO $db): array {
    $sources = [
        'surveys' => fn() => home_surveys($db),
        'ter' => fn() => home_teaching($db),
        'licensure' => fn() => home_licensure($db),
        'kpi' => fn() => $db->query("SELECT (SELECT COUNT(*) FROM university_kpi_directions) AS directions,
            (SELECT COUNT(*) FROM university_kpi_indicators) AS kpis,
            COUNT(*) AS actuals, COUNT(DISTINCT indicator_id) AS withActuals, MIN(report_year) AS firstYear, MAX(report_year) AS lastYear
            FROM university_kpi_yearly WHERE COALESCE(TRIM(actual_value),'') <> ''
            AND LOWER(TRIM(actual_value)) NOT IN ('no actual data','not yet available')")->fetch(),
        'publications' => fn() => home_publications($db),
        'infrastructure' => fn() => $db->query('SELECT period, COUNT(*) AS projects, SUM(actual >= 100) AS completed
            FROM infrastructure_reports GROUP BY period ORDER BY period DESC LIMIT 1')->fetch() ?: ['period' => '', 'projects' => 0, 'completed' => 0],
        'annual' => fn() => $db->query('SELECT COUNT(*) AS reports, MAX(report_year) AS latestYear FROM annual_reports')->fetch(),
        'finance' => function () use ($db) {
            $years = [];
            foreach ($db->query('SELECT fiscal_year, content FROM finance_years') as $row) $years[$row['fiscal_year']] = json_decode($row['content'], true);
            return ['years' => (object) $years];
        }
    ];
    $summaries = [];
    foreach ($sources as $name => $read) {
        try { $summaries[$name] = $read(); }
        catch (Throwable $error) { error_log('Home dashboard summary unavailable for ' . $name . ': ' . $error->getCode()); }
    }
    return $summaries;
}
