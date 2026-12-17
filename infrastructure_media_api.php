<?php
declare(strict_types=1);
require_once __DIR__.'/private/auth.php';
require_once __DIR__.'/private/change_history.php';
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function media_reply(int $code,array $data): never {http_response_code($code);header('Content-Type: application/json; charset=utf-8');echo json_encode($data,JSON_UNESCAPED_UNICODE|JSON_INVALID_UTF8_SUBSTITUTE);exit;}
try {
 $config=require __DIR__.'/private/config.php';
 $db=new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',$config['db_host'],$config['db_port'],$config['db_name']),$config['db_user'],$config['db_password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
 $user=ome_current_user($db);if(!$user)media_reply(401,['error'=>'Sign in to view project images.']);
 $action=$_GET['action']??'list';$method=$_SERVER['REQUEST_METHOD'];
 if($method==='GET' && $action==='list') {
  try{$items=$db->query('SELECT id,report_id,category,image_date FROM infrastructure_media ORDER BY id')->fetchAll();}
  catch(PDOException $e){if($e->getCode()!=='42S02')throw $e;$items=[];}
  media_reply(200,['images'=>$items]);
 }
 if($method==='GET' && $action==='image') {
  $id=filter_input(INPUT_GET,'id',FILTER_VALIDATE_INT);if(!$id||$id<1)media_reply(400,['error'=>'Invalid image.']);
  $q=$db->prepare('SELECT m.mime,m.image_data FROM infrastructure_media m JOIN infrastructure_reports r ON r.id=m.report_id WHERE m.id=?');$q->execute([$id]);$row=$q->fetch();
  if(!$row)media_reply(404,['error'=>'Image not found.']);header('Content-Type: '.$row['mime']);echo $row['image_data'];exit;
 }
 if($method!=='POST' || !in_array($action,['upload','delete'],true))media_reply(404,['error'=>'Unknown action.']);
 if($user['role']!=='admin'||($_SERVER['HTTP_ORIGIN']??'')!==rtrim((string)($config['app_origin']??''),'/'))media_reply(403,['error'=>'Administrator access from the OME website is required.']);
 if($action==='upload') {
  $id=filter_var($_POST['report_id']??null,FILTER_VALIDATE_INT);$category=$_POST['category']??'';$date=trim((string)($_POST['image_date']??''));
  if(!$id||$id<1||!in_array($category,['rendering','plan','progress','image'],true))media_reply(422,['error'=>'Choose a valid project and image type.']);
  if($date!==''&&(!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)||!checkdate((int)substr($date,5,2),(int)substr($date,8,2),(int)substr($date,0,4))))media_reply(422,['error'=>'Enter a valid image date.']);
  $f=$_FILES['image']??null;if(!$f||$f['error']!==UPLOAD_ERR_OK||!is_uploaded_file($f['tmp_name'])||$f['size']<1||$f['size']>2097152)media_reply(422,['error'=>'Choose a JPEG, PNG, or WebP image up to 2 MB.']);
  $bytes=file_get_contents($f['tmp_name']);$info=@getimagesizefromstring($bytes);$allowed=['image/jpeg','image/png','image/webp'];
  if(!$info||!in_array($info['mime'],$allowed,true)||$info[0]*$info[1]>40000000)media_reply(422,['error'=>'Choose a valid JPEG, PNG, or WebP image.']);
  try{$db->query('SELECT id FROM infrastructure_media LIMIT 0');}catch(PDOException $e){if($e->getCode()!=='42S02')throw $e;try{$db->exec("CREATE TABLE IF NOT EXISTS infrastructure_media (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,report_id INT UNSIGNED NOT NULL,category VARCHAR(20) NOT NULL,image_date DATE NULL,mime VARCHAR(20) NOT NULL,image_data MEDIUMBLOB NOT NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,KEY infra_media_report (report_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");}catch(PDOException $e){media_reply(503,['error'=>'Image storage is unavailable. Import db/infrastructure_media.sql in the website database.']);}}
  $db->beginTransaction();$q=$db->prepare('SELECT id FROM infrastructure_reports WHERE id=? FOR UPDATE');$q->execute([$id]);if(!$q->fetch()){ $db->rollBack();media_reply(404,['error'=>'Project record not found.']); }
  $q=$db->prepare('SELECT COUNT(*) FROM infrastructure_media WHERE report_id=?');$q->execute([$id]);if((int)$q->fetchColumn()>=10){$db->rollBack();media_reply(422,['error'=>'A quarterly project record can have up to 10 images.']);}
  $q=$db->prepare('INSERT INTO infrastructure_media (report_id,category,image_date,mime,image_data) VALUES (?,?,?,?,?)');$q->execute([$id,$category,$date?:null,$info['mime'],$bytes]);$imageId=(int)$db->lastInsertId();ome_log_change($db,$user,'infrastructure','add-image',$imageId);$db->commit();media_reply(201,['id'=>$imageId]);
 }
 if(!str_starts_with(strtolower($_SERVER['CONTENT_TYPE']??''),'application/json'))media_reply(415,['error'=>'JSON required.']);
 $input=json_decode(file_get_contents('php://input'),true);$id=$input['id']??null;if(!is_int($id)||$id<1)media_reply(422,['error'=>'Invalid image.']);
 $db->beginTransaction();$q=$db->prepare('DELETE FROM infrastructure_media WHERE id=?');$q->execute([$id]);if(!$q->rowCount()){$db->rollBack();media_reply(404,['error'=>'Image not found.']);}ome_log_change($db,$user,'infrastructure','delete-image',$id);$db->commit();media_reply(200,['id'=>$id]);
}catch(Throwable $e){if(isset($db)&&$db->inTransaction())$db->rollBack();error_log('Infrastructure image: '.$e->getMessage());media_reply(503,['error'=>'Project images could not be accessed. Please try again.']);}
