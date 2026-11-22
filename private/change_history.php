<?php
declare(strict_types=1);

function ome_log_change(PDO $db, array $actor, string $module, string $action, int|string $reference = ''): void {
    $db->prepare('INSERT INTO ome_change_history (module, action_name, record_ref, actor_id, actor_name, created_at) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())')
        ->execute([$module, $action, (string) $reference, (int) $actor['id'], (string) $actor['full_name']]);
}
