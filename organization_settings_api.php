<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
require_once __DIR__.'/private/auth.php';
require_once __DIR__.'/private/change_history.php';
require_once __DIR__.'/private/publication_history.php';
require_once __DIR__.'/private/organization_directory.php';
function directory_reply(int $status,array $data): never { http_response_code($status); echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE); exit; }
try {
  $config=require __DIR__.'/private/config.php';
  $db=new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',$config['db_host'],$config['db_port'],$config['db_name']),$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
  $user=ome_current_user($db); if (!$user) directory_reply(401,['error'=>'Please sign in.']);
  $canEdit=$user['role']==='admin';
  $method=$_SERVER['REQUEST_METHOD']??'GET'; $action=$_GET['action']??'';
  if ($method==='GET' && $action==='data') {
    $directory=ome_organization_directory($db);
    $faculty=$db->query('SELECT r.id,r.first_name,r.last_name,r.college,r.department,r.period_id,p.school_year,p.semester FROM ter_faculty_records r JOIN ter_periods p ON p.id=r.period_id ORDER BY r.last_name,r.first_name,p.school_year DESC,p.semester DESC')->fetchAll();
    foreach($faculty as &$row) [$row['college'],$row['department']]=ome_organization_names($directory,$row['college'],$row['department']); unset($row);
    directory_reply(200,['directory'=>$directory,'faculty'=>$faculty,'canEdit'=>$canEdit]);
  }
  if ($method!=='POST') directory_reply(404,['error'=>'Route not found.']);
  if (!$canEdit) directory_reply(403,['error'=>'Administrator access is required.']);
  if (($_SERVER['HTTP_ORIGIN']??'')!==rtrim((string)($config['app_origin']??''),'/')) directory_reply(403,['error'=>'Request origin is not allowed.']);
  if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE']??''),'application/json')) directory_reply(415,['error'=>'JSON required.']);
  $raw=file_get_contents('php://input'); if ($raw===false || strlen($raw)>10000) directory_reply(413,['error'=>'Request is too large.']); $input=json_decode($raw,true); if (!is_array($input)) directory_reply(400,['error'=>'Invalid request.']);
  if ($action==='faculty-matches') {
    $id=$input['id']??0; if (!is_int($id)||$id<1) directory_reply(400,['error'=>'Invalid faculty record.']);
    $q=$db->prepare('SELECT first_name,last_name FROM ter_faculty_records WHERE id=?'); $q->execute([$id]); $person=$q->fetch(); if (!$person) directory_reply(404,['error'=>'Faculty record not found.']);
    $q=$db->prepare('SELECT r.id,r.first_name,r.last_name,r.college,r.department,p.semester,p.school_year FROM ter_faculty_records r JOIN ter_periods p ON p.id=r.period_id WHERE BINARY r.first_name=BINARY ? AND BINARY r.last_name=BINARY ? ORDER BY p.school_year DESC,p.semester DESC,r.id'); $q->execute([$person['first_name'],$person['last_name']]); $faculty=$q->fetchAll();
    $forward=$person['first_name'].' '.$person['last_name']; $reverse=$person['last_name'].', '.$person['first_name'];
    $q=$db->prepare('SELECT id,author_name,school,college,department,publication_title,publication_date FROM scopus_publications WHERE BINARY author_name=BINARY ? OR BINARY author_name=BINARY ? ORDER BY publication_date DESC,id DESC'); $q->execute([$forward,$reverse]);
    $publications=array_values(array_filter($q->fetchAll(),static fn($row)=>ome_organization_is_gsc((string)$row['school'])));
    directory_reply(200,['faculty'=>$faculty,'publications'=>$publications]);
  }
  if ($action==='faculty-save') {
    $id=$input['id']??0; $collegeId=$input['college_id']??0; $departmentId=$input['department_id']??0;
    $first=trim((string)($input['first_name']??'')); $last=trim((string)($input['last_name']??'')); $original=$input['original']??null;
    $faculty=$input['faculty']??null; $publications=$input['publications']??null;
    if (!is_int($id)||$id<1||!is_int($collegeId)||!is_int($departmentId)||$collegeId<1||$departmentId<1||$first===''||$last===''||(function_exists('mb_strlen')?mb_strlen($first,'UTF-8'):strlen($first))>150||(function_exists('mb_strlen')?mb_strlen($last,'UTF-8'):strlen($last))>150||!is_array($original)||!is_string($original['first_name']??null)||!is_string($original['last_name']??null)||!is_array($faculty)||!is_array($publications)||count($faculty)>1000||count($publications)>1000) directory_reply(400,['error'=>'Enter valid details and review the matching records.']);
    $q=$db->prepare('SELECT c.name AS college,d.name AS department FROM ome_colleges c JOIN ome_departments d ON d.college_id=c.id WHERE c.id=? AND d.id=? AND c.active=1 AND d.active=1'); $q->execute([$collegeId,$departmentId]); $org=$q->fetch(); if (!$org) directory_reply(400,['error'=>'Select a valid college and its department.']);
    $oldFirst=$original['first_name']; $oldLast=$original['last_name']; $forward=$oldFirst.' '.$oldLast; $reverse=$oldLast.', '.$oldFirst; $seen=[]; $anchor=false;
    if ($publications) pub_history_ready($db);
    $db->beginTransaction();
    $read=$db->prepare('SELECT id,first_name,last_name,college,department FROM ter_faculty_records WHERE id=? FOR UPDATE');
    $write=$db->prepare('UPDATE ter_faculty_records SET first_name=?,last_name=?,college=?,department=?,organization_college_id=?,organization_department_id=? WHERE id=?');
    foreach($faculty as $entry) {
      $rowId=$entry['id']??null; if (!is_int($rowId)||$rowId<1||isset($seen['t'.$rowId])) throw new DomainException('Invalid faculty selection.'); $seen['t'.$rowId]=true;
      $read->execute([$rowId]); $old=$read->fetch();
      if (!$old || $old['first_name']!==$oldFirst || $old['last_name']!==$oldLast || ($entry['college']??null)!==$old['college'] || ($entry['department']??null)!==$old['department']) throw new DomainException('A selected faculty record changed. Review the matches again.');
      if ($rowId===$id) $anchor=true;
      $write->execute([$first,$last,$org['college'],$org['department'],$collegeId,$departmentId,$rowId]);
    }
    if (!$anchor) throw new DomainException('The original faculty record must remain selected.');
    $publicationIds = array_column($publications, 'id');
    $before = pub_snapshot($db, $publicationIds);
    $read=$db->prepare('SELECT id,author_name,school,college,department,publication_title,publication_date FROM scopus_publications WHERE id=? FOR UPDATE');
    $write=$db->prepare('UPDATE scopus_publications SET author_name=?,college=?,department=?,organization_college_id=?,organization_department_id=? WHERE id=?');
    foreach($publications as $entry) {
      $rowId=$entry['id']??null; if (!is_int($rowId)||$rowId<1||isset($seen['p'.$rowId])) throw new DomainException('Invalid publication selection.'); $seen['p'.$rowId]=true;
      $read->execute([$rowId]); $old=$read->fetch();
      if (!$old || !ome_organization_is_gsc((string)$old['school']) || !in_array($old['author_name'],[$forward,$reverse],true)) throw new DomainException('A selected publication is no longer an exact MSU-General Santos match.');
      foreach(['author_name','school','college','department','publication_title','publication_date'] as $field) if (($entry[$field]??null)!==$old[$field]) throw new DomainException('A selected publication changed. Review the matches again.');
      $newAuthor=$old['author_name']===$reverse ? $last.', '.$first : $first.' '.$last;
      $write->execute([$newAuthor,$org['college'],$org['department'],$collegeId,$departmentId,$rowId]);
    }
    ome_log_change($db, $user, 'directory', 'edit-faculty-affiliations', $id);
    if ($publicationIds) pub_record_change($db, $user, 'edit-faculty-affiliations', min($publicationIds), $before, pub_snapshot($db, $publicationIds));
    $db->commit(); directory_reply(200,['ok'=>true,'faculty_updated'=>count($faculty),'publications_updated'=>count($publications)]);
  }
  $type=$input['type']??''; if (!in_array($type,['college','department'],true)) directory_reply(400,['error'=>'Invalid directory entry.']);
  $name=trim((string)($input['name']??'')); if ($name==='' || (function_exists('mb_strlen')?mb_strlen($name,'UTF-8'):strlen($name))>180) directory_reply(400,['error'=>'Enter a name of up to 180 characters.']);
  $id=$input['id']??0; if (!is_int($id)||$id<0) directory_reply(400,['error'=>'Invalid entry.']);
  $kind=$input['kind']??''; $allowed=$type==='college'?['college','institute','office']:['department','laboratory']; if (!in_array($kind,$allowed,true)) directory_reply(400,['error'=>'Select a valid type.']);
  $collegeId=$input['college_id']??0; if ($type==='department' && (!is_int($collegeId)||$collegeId<1)) directory_reply(400,['error'=>'Select a college or institute.']);
  $db->beginTransaction();
  $operation = ($id ? 'edit-' : 'add-') . $type;
  if ($type==='college') {
    $q=$db->prepare('SELECT id FROM ome_colleges WHERE name=? AND id<>? UNION ALL SELECT college_id FROM ome_college_aliases WHERE alias=? AND college_id<>?'); $q->execute([$name,$id,$name,$id]); if ($q->fetch()) { $db->rollBack(); directory_reply(409,['error'=>'That name is already used by another college or alias.']); }
    if ($id) { $q=$db->prepare('SELECT name FROM ome_colleges WHERE id=? FOR UPDATE'); $q->execute([$id]); $old=$q->fetchColumn(); if ($old===false) { $db->rollBack(); directory_reply(404,['error'=>'College not found.']); } $q=$db->prepare('INSERT IGNORE INTO ome_college_aliases (alias,college_id) VALUES (?,?)'); $q->execute([$old,$id]); $q=$db->prepare('UPDATE ome_colleges SET name=?,kind=? WHERE id=?'); $q->execute([$name,$kind,$id]); }
    else { $q=$db->prepare('INSERT INTO ome_colleges (name,kind) VALUES (?,?)'); $q->execute([$name,$kind]); $id=(int)$db->lastInsertId(); }
  } else {
    $q=$db->prepare('SELECT id FROM ome_colleges WHERE id=? AND active=1'); $q->execute([$collegeId]); if (!$q->fetch()) { $db->rollBack(); directory_reply(400,['error'=>'Select an existing college or institute.']); }
    $q=$db->prepare('SELECT id FROM ome_departments WHERE college_id=? AND name=? AND id<>? UNION ALL SELECT department_id FROM ome_department_aliases WHERE college_id=? AND alias=? AND department_id<>?'); $q->execute([$collegeId,$name,$id,$collegeId,$name,$id]); if ($q->fetch()) { $db->rollBack(); directory_reply(409,['error'=>'That department or alias already exists under this college.']); }
    if ($id) { $q=$db->prepare('SELECT name,college_id FROM ome_departments WHERE id=? FOR UPDATE'); $q->execute([$id]); $old=$q->fetch(); if (!$old) { $db->rollBack(); directory_reply(404,['error'=>'Department not found.']); } if ((int)$old['college_id']!==$collegeId) { $db->rollBack(); directory_reply(400,['error'=>'Moving an existing department between colleges requires a data review.']); } $q=$db->prepare('INSERT IGNORE INTO ome_department_aliases (college_id,alias,department_id) VALUES (?,?,?)'); $q->execute([$collegeId,$old['name'],$id]); $q=$db->prepare('UPDATE ome_departments SET name=?,kind=? WHERE id=?'); $q->execute([$name,$kind,$id]); }
    else { $q=$db->prepare('INSERT INTO ome_departments (college_id,name,kind) VALUES (?,?,?)'); $q->execute([$collegeId,$name,$kind]); $id=(int)$db->lastInsertId(); }
  }
  ome_log_change($db, $user, 'directory', $operation, $id);
  $db->commit(); directory_reply(200,['ok'=>true]);
} catch (DomainException $e) { if (isset($db) && $db->inTransaction()) $db->rollBack(); directory_reply(409,['error'=>$e->getMessage()]); } catch (Throwable $e) { if (isset($db) && $db->inTransaction()) $db->rollBack(); error_log('Directory settings: '.$e->getMessage()); directory_reply(500,['error'=>'Unable to save directory settings. Check that the organization database migration is installed.']); }
