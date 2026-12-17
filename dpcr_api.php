<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
require_once __DIR__.'/private/auth.php';
require_once __DIR__.'/private/change_history.php';
function reply(int $status,array $data): never {
    http_response_code($status);
    echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function clean_text(mixed $value,int $limit): string {
    if (!is_string($value)) throw new InvalidArgumentException('A field contains invalid text.');
    $value=trim($value);
    if ((function_exists('mb_strlen') ? mb_strlen($value,'UTF-8') : strlen($value))>$limit) throw new InvalidArgumentException('A field is too long.');
    return $value;
}
try {
    $config=require __DIR__.'/private/config.php';
    $db=new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',$config['db_host'],$config['db_port'],$config['db_name']),$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    $user=ome_current_user($db);
    if (!$user) reply(401,['error'=>'Please sign in to continue.']);
    if ($user['role']!=='admin') reply(403,['error'=>'Administrator access is required.']);
    $method=$_SERVER['REQUEST_METHOD']??'GET';
    $action=$_GET['action']??'';
    if ($method==='GET' && $action==='list') {
        try {$records=$db->query('SELECT id,office,period_start,period_end,ratee,updated_at FROM ome_dpcr_records ORDER BY updated_at DESC,id DESC')->fetchAll();}
        catch (PDOException $e) {if ($e->getCode()!=='42S02') throw $e; $records=[];}
        reply(200,['records'=>$records,'canEdit'=>$user['role']==='admin']);
    }
    if ($method==='GET' && $action==='get') {
        $id=filter_input(INPUT_GET,'id',FILTER_VALIDATE_INT);
        if (!$id || $id<1) reply(400,['error'=>'Invalid record.']);
        $q=$db->prepare('SELECT id,payload,updated_at FROM ome_dpcr_records WHERE id=?');
        $q->execute([$id]);$row=$q->fetch();
        if (!$row) reply(404,['error'=>'DPCR record not found.']);
        $row['record']=json_decode($row['payload'],true,64,JSON_THROW_ON_ERROR);
        unset($row['payload']);reply(200,$row);
    }
    if ($method==='GET' && $action==='trash') {
        if ($user['role']!=='admin') reply(403,['error'=>'Administrator access is required.']);
        try {$rows=$db->query('SELECT id,office,period_start,period_end,ratee,deleted_at FROM ome_dpcr_trash ORDER BY deleted_at DESC,id DESC')->fetchAll();}
        catch (PDOException $e) {if ($e->getCode()!=='42S02') throw $e; $rows=[];}
        reply(200,['records'=>$rows]);
    }
    if ($method!=='POST' || !in_array($action,['save','delete','restore'],true)) reply(404,['error'=>'Route not found.']);
    if ($user['role']!=='admin') reply(403,['error'=>'Administrator access is required.']);
    if (($_SERVER['HTTP_ORIGIN']??'')!==rtrim((string)($config['app_origin']??''),'/')) reply(403,['error'=>'Request origin is not allowed.']);
    $raw=file_get_contents('php://input');
    if (strlen($raw)>1000000) reply(413,['error'=>'The DPCR record is too large.']);
    $input=json_decode($raw,true,64,JSON_THROW_ON_ERROR);
    if (!is_array($input)) reply(400,['error'=>'Invalid DPCR request.']);
    $id=$input['id']??0;if (!is_int($id)||$id<0) reply(400,['error'=>'Invalid record.']);
    if ($action==='delete' || $action==='restore') {
        if ($id<1) reply(400,['error'=>'Invalid record.']);
        try {$db->query('SELECT id FROM ome_dpcr_trash LIMIT 0');}
        catch (PDOException $e) {
            if ($e->getCode()!=='42S02') throw $e;
            if ($action==='restore') reply(404,['error'=>'Deleted record not found.']);
            try {$db->exec("CREATE TABLE IF NOT EXISTS ome_dpcr_trash (
                id INT UNSIGNED NOT NULL PRIMARY KEY, office VARCHAR(255) NOT NULL,
                period_start VARCHAR(255) NOT NULL, period_end VARCHAR(255) NOT NULL,
                ratee VARCHAR(255) NOT NULL, payload MEDIUMTEXT NOT NULL, updated_by INT UNSIGNED NOT NULL,
                updated_at TIMESTAMP NOT NULL, deleted_by INT UNSIGNED NOT NULL,
                deleted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");}
            catch (PDOException $createError) {error_log('DPCR trash setup: '.$createError->getMessage());reply(503,['error'=>'Recently Deleted could not be set up. Import db/dpcr_schema.sql in the website database, then try again.']);}
        }
        $db->beginTransaction();
        $source=$action==='delete'?'ome_dpcr_records':'ome_dpcr_trash';
        try { $q=$db->prepare("SELECT * FROM $source WHERE id=? FOR UPDATE");$q->execute([$id]); }
        catch (PDOException $e) {if($e->getCode()==='42S02'){$db->rollBack();reply(404,['error'=>'DPCR record not found.']);}throw $e;}
        $row=$q->fetch();if (!$row) {$db->rollBack();reply(404,['error'=>'DPCR record not found.']);}
        if ($action==='delete') {
            $q=$db->prepare('INSERT INTO ome_dpcr_trash (id,office,period_start,period_end,ratee,payload,updated_by,updated_at,deleted_by) VALUES (?,?,?,?,?,?,?,?,?)');
            $q->execute([$id,$row['office'],$row['period_start'],$row['period_end'],$row['ratee'],$row['payload'],$row['updated_by'],$row['updated_at'],$user['id']]);
        } else {
            $q=$db->prepare('SELECT id FROM ome_dpcr_records WHERE id=? FOR UPDATE');$q->execute([$id]);
            if ($q->fetch()) {$db->rollBack();reply(409,['error'=>'A record with this ID already exists. The deleted record was kept.']);}
            $q=$db->prepare('INSERT INTO ome_dpcr_records (id,office,period_start,period_end,ratee,payload,updated_by,updated_at) VALUES (?,?,?,?,?,?,?,?)');
            $q->execute([$id,$row['office'],$row['period_start'],$row['period_end'],$row['ratee'],$row['payload'],$row['updated_by'],$row['updated_at']]);
        }
        $q=$db->prepare("DELETE FROM $source WHERE id=?");$q->execute([$id]);
        ome_log_change($db,$user,'dpcr',$action,$id);
        $db->commit();reply(200,['id'=>$id]);
    }
    if (!is_array($input['record']??null)) reply(400,['error'=>'Invalid DPCR record.']);
    $record=$input['record'];$clean=[];
    foreach (['office','ratee','ratee_signature','period_start','period_end','date','supervisor','reviewed_date','approved_date','discussed_date','assessed_date','final_date'] as $field) $clean[$field]=clean_text($record[$field]??'',255);
    foreach (['comments','average_rating','final_average_rating'] as $field) $clean[$field]=clean_text($record[$field]??'',5000);
    if ($clean['office']==='' || $clean['period_start']==='' || $clean['period_end']==='') reply(400,['error'=>'Enter the office and reporting period.']);
    if (!is_array($record['rows']??null) || count($record['rows'])>150) reply(400,['error'=>'Check the performance rows.']);
    $clean['rows']=[];
    foreach ($record['rows'] as $row) {
        if (!is_array($row)) reply(400,['error'=>'Invalid performance row.']);
        $entry=[];
        foreach (['output','indicator','budget','accountable','actual','q','e','t','a','remarks'] as $field) $entry[$field]=clean_text($row[$field]??'',5000);
        $clean['rows'][]=$entry;
    }
    try { $db->query('SELECT id FROM ome_dpcr_records LIMIT 0'); }
    catch (PDOException $e) {
        if ($e->getCode()!=='42S02') throw $e;
        try { $db->exec("CREATE TABLE IF NOT EXISTS ome_dpcr_records (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        office VARCHAR(255) NOT NULL, period_start VARCHAR(255) NOT NULL, period_end VARCHAR(255) NOT NULL,
        ratee VARCHAR(255) NOT NULL, payload MEDIUMTEXT NOT NULL, updated_by INT UNSIGNED NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY dpcr_office_idx (office(100))
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"); }
        catch (PDOException $createError) {error_log('DPCR table setup: '.$createError->getMessage());reply(503,['error'=>'DPCR storage could not be set up automatically. Import db/dpcr_schema.sql in the website database, then try again.']);}
    }
    $db->beginTransaction();
    $payload=json_encode($clean,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
    if ($id) {
        $q=$db->prepare('SELECT id FROM ome_dpcr_records WHERE id=? FOR UPDATE');$q->execute([$id]);if(!$q->fetch()) { $db->rollBack();reply(404,['error'=>'DPCR record not found.']); }
        $q=$db->prepare('UPDATE ome_dpcr_records SET office=?,period_start=?,period_end=?,ratee=?,payload=?,updated_by=? WHERE id=?');
        $q->execute([$clean['office'],$clean['period_start'],$clean['period_end'],$clean['ratee'],$payload,$user['id'],$id]);
    } else {
        $q=$db->prepare('INSERT INTO ome_dpcr_records (office,period_start,period_end,ratee,payload,updated_by) VALUES (?,?,?,?,?,?)');
        $q->execute([$clean['office'],$clean['period_start'],$clean['period_end'],$clean['ratee'],$payload,$user['id']]);$id=(int)$db->lastInsertId();
    }
    ome_log_change($db,$user,'dpcr','save',$id);
    $db->commit();reply(200,['id'=>$id]);
} catch (InvalidArgumentException|JsonException $e) {if(isset($db)&&$db->inTransaction())$db->rollBack();reply(400,['error'=>$e instanceof InvalidArgumentException?$e->getMessage():'Invalid request.']);}
catch (Throwable $e) {if(isset($db)&&$db->inTransaction())$db->rollBack();error_log('DPCR: '.$e->getMessage());reply(500,['error'=>'Could not access the DPCR records. Check the server database configuration.']);}
