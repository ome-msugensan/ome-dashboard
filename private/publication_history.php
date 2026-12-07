<?php
declare(strict_types=1);

// Keep the existing activity entry as the event. Store one immutable pair per affected author row.
function pub_history_ready(PDO $db): void {
    try {
        $db->query('SELECT 1 FROM ome_publication_change_rows LIMIT 0');
    } catch (PDOException $e) {
        if ($e->getCode() !== '42S02') throw $e;
        $db->exec('CREATE TABLE IF NOT EXISTS ome_publication_change_rows (
            event_id BIGINT UNSIGNED NOT NULL, row_id INT UNSIGNED NOT NULL,
            publication_title VARCHAR(1000) NOT NULL, before_data MEDIUMTEXT, after_data MEDIUMTEXT,
            PRIMARY KEY (event_id, row_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    }
}

// A null selection is used only for the legacy edit-matching operation, which can change several publications.
function pub_snapshot(PDO $db, ?array $ids): array {
    if ($ids === []) return [];
    $where = $ids === null ? '' : ' WHERE id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')';
    $q = $db->prepare('SELECT id, publication_title, publication_date, publication_venue, volume_issue, doi, scopus_eid,
        author_name, school, college, department, is_unpublished, unpublished_reason FROM scopus_publications'
        . $where . ' ORDER BY id FOR UPDATE');
    $q->execute($ids ?? []);
    return array_column($q->fetchAll(PDO::FETCH_ASSOC), null, 'id');
}

function pub_record_change(PDO $db, array $actor, string $action, int $reference, array $before, array $after): void {
    $changes = [];
    foreach ($before + $after as $id => $_) {
        $old = $before[$id] ?? null;
        $new = $after[$id] ?? null;
        if ($old !== $new) $changes[$id] = [$old, $new];
    }
    if (!$changes) return;
    ome_log_change($db, $actor, 'publications', $action, $reference);
    $event = $db->lastInsertId();
    $insert = $db->prepare('INSERT INTO ome_publication_change_rows
        (event_id,row_id,publication_title,before_data,after_data) VALUES (?,?,?,?,?)');
    foreach ($changes as $id => [$old, $new]) {
        $insert->execute([$event, $id, ($new ?? $old)['publication_title'],
            $old === null ? null : json_encode($old, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            $new === null ? null : json_encode($new, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
    }
}

function pub_history_read(PDO $db): array {
    if (isset($_GET['event'])) {
        $event = $_GET['event'];
        if (!is_string($event) || !ctype_digit($event)) pub_send(400, ['error'=>'Invalid log entry.']);
        $q = $db->prepare('SELECT row_id,before_data,after_data FROM ome_publication_change_rows WHERE event_id=? ORDER BY row_id');
        $q->execute([$event]);
        $rows = [];
        foreach ($q as $r) {
            $rows[] = ['id'=>$r['row_id'], 'before'=>json_decode($r['before_data'] ?? 'null',true,512,JSON_THROW_ON_ERROR),
                'after'=>json_decode($r['after_data'] ?? 'null',true,512,JSON_THROW_ON_ERROR)];
        }
        return ['rows'=>$rows];
    }
    $before = $_GET['before'] ?? '';
    if (!is_string($before) || ($before !== '' && !ctype_digit($before))) pub_send(400, ['error'=>'Invalid page.']);
    $q = $db->prepare("SELECT h.id,h.action_name,h.record_ref,h.actor_name,h.created_at,
        (SELECT d.publication_title FROM ome_publication_change_rows d WHERE d.event_id=h.id ORDER BY d.row_id LIMIT 1) AS title,
        (SELECT COUNT(DISTINCT d.publication_title) FROM ome_publication_change_rows d WHERE d.event_id=h.id) AS title_count,
        (SELECT p.publication_title FROM scopus_publications p WHERE p.id=CAST(h.record_ref AS UNSIGNED)) AS current_title
        FROM ome_change_history h WHERE h.module='publications'" . ($before === '' ? '' : ' AND h.id < ?') . ' ORDER BY h.id DESC LIMIT 26');
    $q->execute($before === '' ? [] : [$before]);
    $rows = $q->fetchAll(PDO::FETCH_ASSOC);
    $more = count($rows) > 25;
    if ($more) array_pop($rows);
    return ['rows'=>$rows, 'more'=>$more];
}
