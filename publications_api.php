<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__ . '/private/auth.php';
require_once __DIR__ . '/private/change_history.php';
require_once __DIR__ . '/private/publication_history.php';
require_once __DIR__ . '/private/organization_directory.php';
function pub_send(int $status, array $data): void { http_response_code($status); echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit; }
try {
    $config = require __DIR__ . '/private/config.php';
    $db = new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $config['db_host'], $config['db_port'], $config['db_name']), $config['db_user'], $config['db_password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $user = ome_current_user($db);
    if (!$user) pub_send(401, ['error' => 'Please sign in to continue.']);
    $action = $_GET['action'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET' && $action === 'data') {
        $canEdit = $user['role'] === 'admin';
        $includeArchive = $canEdit || ($_GET['scope'] ?? '') === 'archive';
        $where = $includeArchive ? '' : ' WHERE is_unpublished = 0';
        $allRows = $db->query("SELECT id, publication_title, publication_date, publication_venue, volume_issue, doi, scopus_eid, author_name, school, college, department, is_unpublished, unpublished_reason FROM scopus_publications$where ORDER BY id")->fetchAll();
        $rows = []; $unpublished = [];
        foreach ($allRows as $row) { if ((int)$row['is_unpublished'] === 1) $unpublished[] = $row; else $rows[] = $row; }
        $directory=ome_organization_directory($db);
        foreach ($rows as &$row) if (ome_organization_is_gsc($row['school'])) [$row['college'],$row['department']]=ome_organization_names($directory,$row['college'],$row['department']);
        unset($row);
        foreach ($unpublished as &$row) if (ome_organization_is_gsc($row['school'])) [$row['college'],$row['department']]=ome_organization_names($directory,$row['college'],$row['department']);
        unset($row);
        pub_send(200, ['rows' => $rows, 'unpublished' => $unpublished, 'canEdit' => $canEdit, 'directory' => $directory]);
    }
    if ($method === 'GET' && $action === 'history') {
        if ($user['role'] !== 'admin') pub_send(403, ['error' => 'OME administrator access is required.']);
        pub_history_ready($db);
        pub_send(200, pub_history_read($db));
    }
    if ($method !== 'POST') pub_send(404, ['error' => 'Route not found.']);
    if (($_SERVER['HTTP_ORIGIN'] ?? '') !== rtrim((string) ($config['app_origin'] ?? ''), '/')) pub_send(403, ['error' => 'Request origin is not allowed.']);
    if ($user['role'] !== 'admin') pub_send(403, ['error' => 'OME administrator access is required.']);
    if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) pub_send(415, ['error' => 'JSON body required.']);
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 400000) pub_send(413, ['error' => 'Request too large.']);
    $input = json_decode($raw, true);
    if (!is_array($input)) pub_send(400, ['error' => 'Invalid request.']);
    $id = $input['id'] ?? 0;
    if (!is_int($id) || $id < 0) pub_send(400, ['error' => 'Invalid record identifier.']);
    pub_history_ready($db);
    if ($action === 'set-publication-status') {
        $ids=$input['ids']??null; $expected=$input['expected_status']??null; $target=$input['status']??null; $reason=$input['reason']??'';
        if (!is_array($ids) || !array_is_list($ids) || !count($ids) || count($ids)>200 || !in_array($target,['active','unpublished'],true) || !in_array($expected,['active','unpublished'],true) || $target===$expected || !is_string($reason) || (function_exists('mb_strlen')?mb_strlen($reason,'UTF-8'):strlen($reason))>500) pub_send(400,['error'=>'Invalid publication status request.']);
        $selected=[]; foreach($ids as $v) { if (!is_int($v) || $v<1 || isset($selected[$v])) pub_send(400,['error'=>'Invalid author records.']); $selected[$v]=true; }
        $norm=static function($v):string { $v=trim((string)$v);return function_exists('mb_strtolower')?mb_strtolower($v,'UTF-8'):strtolower($v); };
        $key=static fn($r)=>json_encode([$norm($r['publication_title']),$norm($r['publication_date']),$norm($r['publication_venue'])],JSON_UNESCAPED_UNICODE);
        $db->beginTransaction();
        $all=$db->query('SELECT id,publication_title,publication_date,publication_venue,is_unpublished FROM scopus_publications FOR UPDATE')->fetchAll();
        $first=null; foreach($all as $row) if(isset($selected[(int)$row['id']])) { $first=$row; break; }
        if (!$first) { $db->rollBack(); pub_send(409,['error'=>'Publication not found. Reload the page.']); }
        $matched=[]; $originalKey=$key($first);
        foreach($all as $row) if($key($row)===$originalKey) {
            if ((int)$row['is_unpublished'] !== ($expected==='unpublished'?1:0) || !isset($selected[(int)$row['id']])) { $db->rollBack(); pub_send(409,['error'=>'This publication or its author list changed, or a matching publication has a different status. Reload and review it before proceeding.']); }
            $matched[(int)$row['id']]=true;
        }
        if(count($matched)!==count($selected)) { $db->rollBack(); pub_send(409,['error'=>'The author list changed. Reload and review the publication.']); }
        $before = pub_snapshot($db, array_keys($selected));
        $update=$db->prepare('UPDATE scopus_publications SET is_unpublished=?, unpublished_reason=? WHERE id=?');
        foreach(array_keys($selected) as $rid) $update->execute([$target==='unpublished'?1:0,$target==='unpublished'?trim($reason):'',$rid]);
        pub_record_change($db, $user, $target === 'unpublished' ? 'move-to-unpublished' : 'restore-publication', min(array_keys($selected)), $before, pub_snapshot($db, array_keys($selected)));
        $db->commit(); pub_send(200,['ok'=>true,'authors'=>count($selected)]);
    }
    if ($action === 'delete-publication') {
        $originals=$input['originals']??null; $status=$input['expected_status']??null;
        if (!is_array($originals) || !array_is_list($originals) || count($originals)<1 || count($originals)>200 || !in_array($status,['active','unpublished'],true)) pub_send(400,['error'=>'Invalid publication selection.']);
        $fields=['publication_title','publication_date','publication_venue','volume_issue','doi','scopus_eid','author_name','school','college','department'];
        $byId=[]; foreach($originals as $row) {
            if(!is_array($row)||!is_int($row['id']??null)||$row['id']<1||isset($byId[$row['id']])) pub_send(400,['error'=>'Invalid author records.']);
            foreach($fields as $field) if(!array_key_exists($field,$row)||!is_string($row[$field])) pub_send(400,['error'=>'Reload the publication before deleting it.']);
            $byId[$row['id']]=$row;
        }
        $norm=static function($v):string { $v=trim((string)$v); return function_exists('mb_strtolower')?mb_strtolower($v,'UTF-8'):strtolower($v); };
        $key=static fn($row)=>json_encode([$norm($row['publication_title']),$norm($row['publication_date']),$norm($row['publication_venue'])],JSON_UNESCAPED_UNICODE);
        $first=reset($byId);$groupKey=$key($first);
        foreach($byId as $row) if($key($row)!==$groupKey) pub_send(400,['error'=>'The selected authors do not belong to the same publication.']);
        $directory=ome_organization_directory($db);$db->beginTransaction();
        $all=$db->query('SELECT id,publication_title,publication_date,publication_venue,volume_issue,doi,scopus_eid,author_name,school,college,department,is_unpublished FROM scopus_publications FOR UPDATE')->fetchAll();
        $found=[];foreach($all as $row) {
            $rid=(int)$row['id'];if($key($row)===$groupKey && ((int)$row['is_unpublished']!==($status==='unpublished'?1:0)||!isset($byId[$rid]))) { $db->rollBack();pub_send(409,['error'=>'The publication or its authors changed. Reload and review before deleting.']); }
            if(!isset($byId[$rid]))continue;
            if($key($row)!==$groupKey || (int)$row['is_unpublished']!==($status==='unpublished'?1:0)) { $db->rollBack();pub_send(409,['error'=>'The publication or its status changed. Reload before deleting.']); }
            if(ome_organization_is_gsc($row['school'])) [$row['college'],$row['department']]=ome_organization_names($directory,$row['college'],$row['department']);
            foreach($fields as $field) if($row[$field]!==$byId[$rid][$field]) { $db->rollBack();pub_send(409,['error'=>'The publication changed. Reload and review before deleting.']); }
            $found[$rid]=true;
        }
        if(count($found)!==count($byId)) { $db->rollBack();pub_send(409,['error'=>'The author list changed. Reload before deleting.']); }
        $before = pub_snapshot($db, array_keys($byId));
        $delete=$db->prepare('DELETE FROM scopus_publications WHERE id=?');foreach(array_keys($byId) as $rid)$delete->execute([$rid]);
        pub_record_change($db, $user, 'delete-publication', min(array_keys($byId)), $before, []);
        $db->commit();pub_send(200,['ok'=>true,'deleted'=>count($byId)]);
    }
    if ($action === 'delete') {
        if (!$id) pub_send(400, ['error' => 'Invalid record identifier.']);
        $db->beginTransaction();
        $before = pub_snapshot($db, [$id]);
        $q = $db->prepare('DELETE FROM scopus_publications WHERE id = ?'); $q->execute([$id]);
        if (!$q->rowCount()) pub_send(404, ['error' => 'Record not found.']);
        pub_record_change($db, $user, 'delete-author-record', $id, $before, []);
        $db->commit();
        pub_send(200, ['ok' => true]);
    }
    if ($action === 'update-publication') {
        $originals=$input['originals']??null; $authors=$input['authors']??null;
        if (!is_array($originals)||!array_is_list($originals)||!count($originals)||count($originals)>200 || !is_array($authors)||!array_is_list($authors)||!count($authors)||count($authors)>200) pub_send(400,['error'=>'Provide the original publication and at least one author.']);
        $limits=['publication_title'=>1000,'publication_date'=>100,'publication_venue'=>1000,'volume_issue'=>100,'doi'=>255,'scopus_eid'=>100,'author_name'=>255,'school'=>500,'college'=>500,'department'=>500];
        $read=static function(array $source,string $field,int $max):string { $v=$source[$field]??'';if(!is_string($v))pub_send(400,['error'=>'Invalid field value.']);$v=trim($v);if((function_exists('mb_strlen')?mb_strlen($v,'UTF-8'):strlen($v))>$max)pub_send(400,['error'=>'A field exceeds its maximum length.']);return $v; };
        $title=$read($input,'publication_title',1000);$date=$read($input,'publication_date',100);$venue=$read($input,'publication_venue',1000);$volumeIssue=$read($input,'volume_issue',100);$doi=$read($input,'doi',255);$eid=$read($input,'scopus_eid',100);if($title==='')pub_send(400,['error'=>'Enter a publication title.']);
        $originalById=[];foreach($originals as $original){if(!is_array($original)||!is_int($original['id']??null)||$original['id']<1||isset($originalById[$original['id']]))pub_send(400,['error'=>'Invalid original author records.']);foreach($limits as $field=>$max)if(!array_key_exists($field,$original)||!is_string($original[$field]))pub_send(400,['error'=>'Reload the publication before editing.']);$originalById[$original['id']]=$original;}
        $directory=ome_organization_directory($db);$prepared=[];$seen=[];
        foreach($authors as $author){
            if(!is_array($author)||!is_int($author['id']??null)||$author['id']<0)pub_send(400,['error'=>'Invalid author record.']);$aid=$author['id'];if($aid && (!isset($originalById[$aid])||isset($seen[$aid])))pub_send(400,['error'=>'Invalid author selection.']);if($aid)$seen[$aid]=true;
            $name=$read($author,'author_name',255);$school=$read($author,'school',500);$college=$read($author,'college',500);$department=$read($author,'department',500);if($name==='')pub_send(400,['error'=>'Enter a name for each author.']);
            if(ome_organization_is_gsc($school)){[$college,$department]=ome_organization_names($directory,$college,$department);[$collegeId,$departmentId]=ome_organization_ids($directory,$college,$department);$old=$aid?$originalById[$aid]:null;$unchanged=$old && ome_organization_is_gsc($old['school']) && $old['college']===$college;$deptUnchanged=$unchanged && $old['department']===$department;if(($college!==''&&$collegeId===null&&!$unchanged)||($department!==''&&$departmentId===null&&!$deptUnchanged))pub_send(400,['error'=>'Choose a valid MSU-General Santos college and department, or leave them blank.']);}
            $prepared[]=['id'=>$aid,'values'=>[$title,$date,$venue,$volumeIssue,$doi,$eid,$name,$school,$college,$department]];
        }
        $norm=static function($v):string { $v=trim((string)$v);return function_exists('mb_strtolower')?mb_strtolower($v,'UTF-8'):strtolower($v);};
        $first=reset($originalById);$key=static fn($row)=>json_encode([$norm($row['publication_title']),$norm($row['publication_date']),$norm($row['publication_venue'])],JSON_UNESCAPED_UNICODE);$originalKey=$key($first);$newKey=$key(['publication_title'=>$title,'publication_date'=>$date,'publication_venue'=>$venue]);
        foreach($originalById as $old)if($key($old)!==$originalKey)pub_send(400,['error'=>'These authors do not belong to the same publication.']);
        $db->beginTransaction();$all=$db->query('SELECT id, publication_title, publication_date, publication_venue, volume_issue, doi, scopus_eid, author_name, school, college, department FROM scopus_publications WHERE is_unpublished=0 FOR UPDATE')->fetchAll();$found=[];
        foreach($all as $row){$rid=(int)$row['id'];if($newKey!==$originalKey && $key($row)===$newKey && !isset($originalById[$rid])){ $db->rollBack();pub_send(409,['error'=>'Another publication already has this title, date and venue. Review that publication before saving.']); }if($key($row)===$originalKey){if(!isset($originalById[$rid])){ $db->rollBack();pub_send(409,['error'=>'The author list changed. Reload the publication and review it again.']); }$found[$rid]=true;}if(!isset($originalById[$rid]))continue;if(ome_organization_is_gsc($row['school']))[$row['college'],$row['department']]=ome_organization_names($directory,$row['college'],$row['department']);foreach(array_keys($limits) as $field)if($row[$field]!==$originalById[$rid][$field]){ $db->rollBack();pub_send(409,['error'=>'This publication changed. Reload it and review the authors before saving.']);}}
        if(count($found)!==count($originalById)){ $db->rollBack();pub_send(409,['error'=>'The publication or an author was changed or removed. Reload it before saving.']); }
        $update=$db->prepare('UPDATE scopus_publications SET publication_title=?,publication_date=?,publication_venue=?,volume_issue=?,doi=?,scopus_eid=?,author_name=?,school=?,college=?,department=? WHERE id=?');$insert=$db->prepare('INSERT INTO scopus_publications (publication_title,publication_date,publication_venue,volume_issue,doi,scopus_eid,author_name,school,college,department) VALUES (?,?,?,?,?,?,?,?,?,?)');
        $before = pub_snapshot($db, array_keys($originalById));
        $savedIds = [];
        foreach ($prepared as $row) {
            if ($row['id']) {
                $update->execute([...$row['values'], $row['id']]);
                $savedIds[] = $row['id'];
            } else {
                $insert->execute($row['values']);
                $savedIds[] = (int)$db->lastInsertId();
            }
        }
        $delete=$db->prepare('DELETE FROM scopus_publications WHERE id=?');foreach($originalById as $rid=>$old)if(!isset($seen[$rid]))$delete->execute([$rid]);
        ome_sync_organization_references($db,'publications');
        pub_record_change($db, $user, 'edit-publication', min(array_keys($originalById)), $before, pub_snapshot($db, $savedIds));
        $db->commit();pub_send(200,['ok'=>true,'authors'=>count($prepared)]);
    }
    if ($action === 'save-publication') {
        $authors = $input['authors'] ?? null;
        if (!is_array($authors) || count($authors) < 1 || count($authors) > 50 || array_keys($authors) !== range(0, count($authors) - 1)) pub_send(400, ['error' => 'Add between 1 and 50 authors.']);
        $readField = static function (array $source, string $name, int $limit): string {
            $value = $source[$name] ?? '';
            if (!is_string($value)) pub_send(400, ['error' => 'Invalid field value.']);
            $value = trim($value);
            if ((function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value)) > $limit) pub_send(400, ['error' => 'A field exceeds its maximum length.']);
            return $value;
        };
        $title = $readField($input, 'publication_title', 1000);
        $date = $readField($input, 'publication_date', 100);
        $venue = $readField($input, 'publication_venue', 1000);
        $volumeIssue = $readField($input, 'volume_issue', 100);
        $doi = $readField($input, 'doi', 255); $eid = $readField($input, 'scopus_eid', 100);
        if ($title === '') pub_send(400, ['error' => 'Enter a publication title.']);
        $records = [];
        foreach ($authors as $author) {
            if (!is_array($author)) pub_send(400, ['error' => 'Invalid author record.']);
            $name = $readField($author, 'author_name', 255);
            if ($name === '') pub_send(400, ['error' => 'Enter a name for each author.']);
            $school=$readField($author, 'school', 500); $college=$readField($author, 'college', 500); $department=$readField($author, 'department', 500);
            if (ome_organization_is_gsc($school)) {
                $directory ??= ome_organization_directory($db);
                [$collegeId,$departmentId]=ome_organization_ids($directory,$college,$department);
                if (($college!=='' && $collegeId===null) || ($department!=='' && $departmentId===null)) pub_send(400,['error'=>'Choose an MSU-General Santos college and department from the shared directory, or leave unknown fields blank.']);
                [$college,$department]=ome_organization_names($directory,$college,$department);
            }
            $records[] = [$title, $date, $venue, $volumeIssue, $doi, $eid, $name, $school, $college, $department];
        }
        $db->beginTransaction();
        if (($input['import_guard'] ?? false) === true) {
            $norm=static function($v):string { $v=trim((string)$v);return function_exists('mb_strtolower')?mb_strtolower($v,'UTF-8'):strtolower($v); };
            $doiKey=static function($v) use ($norm):string { return preg_replace('~^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)~','',$norm($v)); };
            $existing=$db->query('SELECT publication_title,doi,scopus_eid FROM scopus_publications FOR UPDATE')->fetchAll();
            foreach($existing as $row) if (($title!=='' && $norm($row['publication_title'])===$norm($title)) || ($eid!=='' && $norm($row['scopus_eid'])===$norm($eid)) || ($doi!=='' && $doiKey($row['doi'])===$doiKey($doi))) { $db->rollBack(); pub_send(409,['error'=>'A publication with this title, DOI or EID already exists. Refresh and review the match.']); }
        }
        $q = $db->prepare('INSERT INTO scopus_publications (publication_title, publication_date, publication_venue, volume_issue, doi, scopus_eid, author_name, school, college, department) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $savedIds = [];
        foreach ($records as $record) {
            $q->execute($record);
            $savedIds[] = (int)$db->lastInsertId();
        }
        ome_sync_organization_references($db,'publications');
        pub_record_change($db, $user, 'add-publication', $savedIds[0], [], pub_snapshot($db, $savedIds));
        $db->commit();
        pub_send(200, ['ok' => true, 'added' => count($records)]);
    }
    if ($action !== 'save') pub_send(404, ['error' => 'Route not found.']);
    $scope = $input['update_scope'] ?? 'record';
    if (!in_array($scope, ['record', 'matching'], true)) pub_send(400, ['error' => 'Choose a valid update scope.']);
    $fields = ['publication_title' => 1000, 'publication_date' => 100, 'publication_venue' => 1000, 'author_name' => 255, 'school' => 500, 'college' => 500, 'department' => 500, 'volume_issue' => 100, 'doi' => 255, 'scopus_eid' => 100];
    $values = [];
    foreach ($fields as $name => $limit) {
        $value = $input[$name] ?? '';
        if (!is_string($value)) pub_send(400, ['error' => 'Invalid field value.']);
        $value = trim($value);
        if ((function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value)) > $limit) pub_send(400, ['error' => 'A field exceeds its maximum length.']);
        $values[] = $value;
    }
    if ($values[0] === '') pub_send(400, ['error' => 'Enter a publication title.']);
    $directory=ome_organization_directory($db);
    if (ome_organization_is_gsc($values[4])) [$values[5],$values[6]]=ome_organization_names($directory,$values[5],$values[6]);
    if ($id) {
        $db->beginTransaction();
        $affectedIds = $scope === 'matching' ? null : [$id];
        $before = pub_snapshot($db, $affectedIds);
        $q = $db->prepare('SELECT publication_title, publication_date, publication_venue, author_name, school, college, department, volume_issue, doi, scopus_eid, organization_college_id, organization_department_id FROM scopus_publications WHERE id = ? FOR UPDATE'); $q->execute([$id]);
        $old = $q->fetch();
        if (!$old) { $db->rollBack(); pub_send(404, ['error' => 'Record not found.']); }
        if (!array_key_exists('volume_issue',$input)) $values[7]=$old['volume_issue'];
        if (!array_key_exists('doi',$input)) $values[8]=$old['doi'];
        if (!array_key_exists('scopus_eid',$input)) $values[9]=$old['scopus_eid'];
        $displayOld=$old;
        if (ome_organization_is_gsc($old['school'])) [$displayOld['college'],$displayOld['department']]=ome_organization_names($directory,$old['college'],$old['department']);
        if (ome_organization_is_gsc($values[4])) {
            [$collegeId,$departmentId]=ome_organization_ids($directory,$values[5],$values[6]);
            $collegeUnchanged=ome_organization_is_gsc($old['school']) && $values[5]===$displayOld['college'];
            $departmentUnchanged=$collegeUnchanged && $values[6]===$displayOld['department'];
            if (($values[5]!=='' && $collegeId===null && !$collegeUnchanged) || ($values[6]!=='' && $departmentId===null && !$departmentUnchanged)) { $db->rollBack(); pub_send(400,['error'=>'Choose an MSU-General Santos college and department from the shared directory, or leave unknown fields blank.']); }
        }
        if ($old['author_name'] !== '' && $values[3] === '') { $db->rollBack(); pub_send(400, ['error' => 'An existing author name cannot be cleared.']); }
        $original = $input['original_values'] ?? null;
        $sharedFields = ['publication_venue' => 2, 'author_name' => 3, 'school' => 4, 'college' => 5, 'department' => 6];
        if (!is_array($original)) { $db->rollBack(); pub_send(400, ['error' => 'Reload the page before editing records.']); }
        foreach (['publication_title','publication_date','volume_issue','doi','scopus_eid'] as $field) if (array_key_exists($field,$original) && $original[$field] !== $old[$field]) { $db->rollBack(); pub_send(409,['error'=>'This publication changed since you opened it. Reload and review it before saving.']); }
        foreach ($sharedFields as $field => $i) {
            if (!isset($original[$field]) || !is_string($original[$field]) || $original[$field] !== $displayOld[$field]) {
                $db->rollBack(); pub_send(409, ['error' => 'This record changed since you opened it. Reload and review it before saving.']);
            }
        }
        // Only an explicit matching scope updates other records.
        if ($scope === 'matching') foreach ($sharedFields as $field => $i) {
            if ($old[$field] !== '' && $values[$i] !== $displayOld[$field]) {
                $guard = in_array($field, ['college','department'], true) ? (ome_organization_is_gsc($old['school']) ? " AND LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')" : ' AND BINARY school = BINARY ?') : '';
                $referenceField=$field==='college'?'organization_college_id':($field==='department'?'organization_department_id':null);
                $byId=$referenceField!==null && $old[$referenceField]!==null;
                $q = $db->prepare('UPDATE scopus_publications SET ' . $field . ' = ? WHERE ' . ($byId?$referenceField.' = ?':'BINARY ' . $field . ' = BINARY ?') . ' AND id <> ?' . $guard);
                $params=[$values[$i], $byId?$old[$referenceField]:$old[$field], $id];
                if (in_array($field, ['college','department'], true) && !ome_organization_is_gsc($old['school'])) $params[]=$old['school'];
                $q->execute($params);
            }
        }
        $q = $db->prepare('UPDATE scopus_publications SET publication_title=?, publication_date=?, publication_venue=?, author_name=?, school=?, college=?, department=?, volume_issue=?, doi=?, scopus_eid=? WHERE id=?');
        $q->execute([...$values, $id]);
        ome_sync_organization_references($db,'publications');
        pub_record_change($db, $user, $scope === 'matching' ? 'edit-matching-records' : 'edit-author-record', $id, $before, pub_snapshot($db, $affectedIds));
        $db->commit();
    } else {
        if (ome_organization_is_gsc($values[4])) { [$collegeId,$departmentId]=ome_organization_ids($directory,$values[5],$values[6]); if (($values[5]!=='' && $collegeId===null) || ($values[6]!=='' && $departmentId===null)) pub_send(400,['error'=>'Choose an MSU-General Santos college and department from the shared directory, or leave unknown fields blank.']); }
        $db->beginTransaction();
        $q = $db->prepare('INSERT INTO scopus_publications (publication_title, publication_date, publication_venue, author_name, school, college, department, volume_issue, doi, scopus_eid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'); $q->execute($values);
        $id = (int) $db->lastInsertId();
        ome_sync_organization_references($db,'publications');
        pub_record_change($db, $user, 'add-author-record', $id, [], pub_snapshot($db, [$id]));
        $db->commit();
    }
    pub_send(200, ['ok' => true]);
} catch (PDOException $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    if ($e->getCode() === '42S02' && str_contains($e->getMessage(), 'ome_change_history')) pub_send(503, ['error' => 'Install the change history database update before saving changes.']);
    error_log('Publications database error: ' . $e->getMessage());
    if ($e->getCode() === '42S22') pub_send(503, ['error' => 'A required publication column is missing. Install the publication database migrations before updating the website.']);
    pub_send($e->getCode() === '42S02' ? 503 : 500, ['error' => $e->getCode() === '42S02' ? 'Publication tables are not installed. Import db/publications_schema.sql and db/publications_seed.sql.' : 'Database error.']);
} catch (Throwable $e) { error_log('Publications API error: ' . $e->getMessage()); pub_send(500, ['error' => 'Server error.']); }
