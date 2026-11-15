<?php
declare(strict_types=1);

/** Shared organization choices; original record values remain untouched. */
function ome_organization_directory(PDO $db): array {
    $colleges = $db->query('SELECT id, name, kind FROM ome_colleges WHERE active=1 ORDER BY name')->fetchAll(PDO::FETCH_ASSOC);
    $departments = $db->query('SELECT d.id, d.college_id, d.name, d.kind FROM ome_departments d JOIN ome_colleges c ON c.id=d.college_id WHERE d.active=1 AND c.active=1 ORDER BY d.name')->fetchAll(PDO::FETCH_ASSOC);
    $collegeAliases = $db->query('SELECT a.alias, a.college_id FROM ome_college_aliases a JOIN ome_colleges c ON c.id=a.college_id WHERE c.active=1')->fetchAll(PDO::FETCH_ASSOC);
    $departmentAliases = $db->query('SELECT a.alias, a.college_id, a.department_id FROM ome_department_aliases a JOIN ome_departments d ON d.id=a.department_id AND d.college_id=a.college_id JOIN ome_colleges c ON c.id=d.college_id WHERE d.active=1 AND c.active=1')->fetchAll(PDO::FETCH_ASSOC);
    return ['colleges'=>$colleges, 'departments'=>$departments, 'collegeAliases'=>$collegeAliases, 'departmentAliases'=>$departmentAliases];
}

function ome_organization_key(string $value): string {
    $value = trim(preg_replace('/\s+/u', ' ', $value));
    return function_exists('mb_strtolower') ? mb_strtolower($value, 'UTF-8') : strtolower($value);
}

/** Resolve only explicit names/aliases; an unrecognized value stays intact. */
function ome_organization_names(array $directory, string $college, string $department = ''): array {
    $collegeKey=ome_organization_key($college); $collegeId=null; $canonicalCollege=$college;
    foreach ($directory['colleges'] as $item) if (ome_organization_key($item['name'])===$collegeKey) { $collegeId=(string)$item['id']; $canonicalCollege=$item['name']; break; }
    if ($collegeId===null) foreach ($directory['collegeAliases'] as $alias) if (ome_organization_key($alias['alias'])===$collegeKey) {
        foreach ($directory['colleges'] as $item) if ((string)$item['id']===(string)$alias['college_id']) { $collegeId=(string)$item['id']; $canonicalCollege=$item['name']; break 2; }
    }
    $departmentKey=ome_organization_key($department); $canonicalDepartment=$department;
    if ($collegeId!==null && $departmentKey!=='') {
        foreach ($directory['departments'] as $item) if ((string)$item['college_id']===$collegeId && ome_organization_key($item['name'])===$departmentKey) { $canonicalDepartment=$item['name']; return [$canonicalCollege,$canonicalDepartment]; }
        foreach ($directory['departmentAliases'] as $alias) if ((string)$alias['college_id']===$collegeId && ome_organization_key($alias['alias'])===$departmentKey) {
            foreach ($directory['departments'] as $item) if ((string)$item['id']===(string)$alias['department_id'] && (string)$item['college_id']===$collegeId) { $canonicalDepartment=$item['name']; break 2; }
        }
    }
    return [$canonicalCollege,$canonicalDepartment];
}

function ome_organization_is_gsc(string $school): bool {
    $name=ome_organization_key(str_replace(["–","—"],'-',$school));
    $name=preg_replace('/\s+/u','',$name);
    return in_array($name,['msu-gsc','mindanaostateuniversity-generalsantos'],true);
}

function ome_organization_ids(array $directory, string $college, string $department = ''): array {
    [$college,$department]=ome_organization_names($directory,$college,$department);
    $collegeId=null; $departmentId=null;
    foreach ($directory['colleges'] as $item) if (ome_organization_key($item['name'])===ome_organization_key($college)) { $collegeId=(int)$item['id']; break; }
    if ($collegeId!==null) foreach ($directory['departments'] as $item) if ((int)$item['college_id']===$collegeId && ome_organization_key($item['name'])===ome_organization_key($department)) { $departmentId=(int)$item['id']; break; }
    return [$collegeId,$departmentId];
}

/** Synchronize references after writes, without rewriting historical text. */
function ome_sync_organization_references(PDO $db, string $module): void {
    $queries=[
        'ter'=>"UPDATE ter_faculty_records r LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias SET r.organization_college_id=COALESCE(c.id,ca.college_id), r.organization_department_id=COALESCE(d.id,da.department_id), r.updated_at=r.updated_at",
        'publications'=>"UPDATE scopus_publications r LEFT JOIN ome_colleges c ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')   AND CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name LEFT JOIN ome_college_aliases ca ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(r.school),'–','-'),'—','-'),' ',''),CHAR(9),'')) IN ('msu-gsc','mindanaostateuniversity-generalsantos')   AND CONVERT(TRIM(r.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.department) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias SET r.organization_college_id=COALESCE(c.id,ca.college_id), r.organization_department_id=COALESCE(d.id,da.department_id), r.updated_at=r.updated_at",
        'licensure'=>"UPDATE licensure_programs p LEFT JOIN ome_colleges c ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(p.college) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias SET p.organization_college_id=COALESCE(c.id,ca.college_id)",
        'survey'=>"UPDATE responses r LEFT JOIN ome_colleges c ON CONVERT(TRIM(r.office) USING utf8mb4) COLLATE utf8mb4_unicode_ci=c.name LEFT JOIN ome_college_aliases ca ON CONVERT(TRIM(r.office) USING utf8mb4) COLLATE utf8mb4_unicode_ci=ca.alias LEFT JOIN ome_departments d ON d.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.unit) USING utf8mb4) COLLATE utf8mb4_unicode_ci=d.name LEFT JOIN ome_department_aliases da ON da.college_id=COALESCE(c.id,ca.college_id) AND CONVERT(TRIM(r.unit) USING utf8mb4) COLLATE utf8mb4_unicode_ci=da.alias SET r.organization_college_id=COALESCE(c.id,ca.college_id), r.organization_department_id=COALESCE(d.id,da.department_id)",
    ];
    if (!isset($queries[$module])) throw new InvalidArgumentException('Invalid organization module');
    $db->exec($queries[$module]);
}
