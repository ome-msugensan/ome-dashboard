/* Read faculty rows from an XLSX workbook in the browser. */
(function (global) {
  'use strict';
  const MAX_XML_BYTES=24*1024*1024;
  function xml(text,label) {
    if(/<!DOCTYPE/i.test(text))throw Error(`${label} contains an unsupported XML declaration.`);
    const doc=new DOMParser().parseFromString(text,'application/xml');
    if(doc.getElementsByTagName('parsererror').length)throw Error(`Could not read ${label}.`);
    return doc;
  }
  const elements=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
  async function readXml(zip,path,required=true) {
    const entry=zip.file(path);
    if(!entry){if(required)throw Error(`The workbook is missing ${path}.`);return null;}
    // Reject unusually large XML before decompressing it in the browser.
    if(entry._data?.uncompressedSize>MAX_XML_BYTES)throw Error('The workbook contains an unusually large worksheet.');
    const text=await entry.async('string');
    if(text.length>MAX_XML_BYTES)throw Error('The workbook contains an unusually large worksheet.');
    return xml(text,path);
  }
  function columnIndex(reference) {
    const match=String(reference||'').match(/^([A-Z]+)/i);if(!match)return -1;
    let index=0;for(const c of match[1].toUpperCase())index=index*26+c.charCodeAt(0)-64;
    return index-1;
  }
  function periodOf(text) {
    const years=new Set(),semesters=new Set();
    for(const match of text.matchAll(/\b(20\d{2})\s*[-–—/]\s*(20\d{2})\b/g))if(Number(match[2])===Number(match[1])+1)years.add(match[1]+'-'+match[2]);
    for(const match of text.matchAll(/\b(first|second|1st|2nd)\s+semester\b|\bsemester\s*[:.\-]?\s*(first|second|1st|2nd|1|2)\b/gi)){const term=match[1]||match[2];semesters.add(/^(first|1st|1)$/i.test(term)?'first':'second');}
    return {year:years.size===1?[...years][0]:'',semester:semesters.size===1?[...semesters][0]:'',ambiguous:years.size>1||semesters.size>1};
  }
  async function open(buffer) {
    if(!global.JSZip)throw Error('The Excel reader is unavailable. Check that the JSZip file was uploaded.');
    let zip;try{zip=await global.JSZip.loadAsync(buffer);}catch(_){throw Error('This is not a readable .xlsx workbook.');}
    const workbook=await readXml(zip,'xl/workbook.xml'),rels=await readXml(zip,'xl/_rels/workbook.xml.rels');
    const targets=new Map(elements(rels,'Relationship').filter(r=>r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')]));
    const sheets=elements(workbook,'sheet').map(s=>{
      const id=s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')||s.getAttribute('r:id');
      let path=targets.get(id)||'';if(path.startsWith('/'))path=path.slice(1);else if(!path.startsWith('xl/'))path='xl/'+path;
      if(!/^xl\/worksheets\/[\w.\-]+\.xml$/i.test(path))return null;
      return {name:s.getAttribute('name')||'Worksheet',path};
    }).filter(Boolean);
    if(!sheets.length)throw Error('No supported worksheets were found in this workbook.');
    const shared=await readXml(zip,'xl/sharedStrings.xml',false),strings=shared?elements(shared,'si').map(item=>elements(item,'t').map(t=>t.textContent).join('')):[];
    const styles=await readXml(zip,'xl/styles.xml',false),percentStyles=new Set();
    if(styles){const formats=new Map(elements(styles,'numFmt').map(n=>[Number(n.getAttribute('numFmtId')),n.getAttribute('formatCode')||'']));const cellXfs=elements(styles,'cellXfs')[0];if(cellXfs)elements(cellXfs,'xf').forEach((xf,i)=>{const id=Number(xf.getAttribute('numFmtId')),format=(formats.get(id)||'').replace(/"[^"]*"/g,'').replace(/\\./g,'').replace(/\[[^\]]*\]/g,'');if(id===9||id===10||/%/.test(format))percentStyles.add(i);});}
    return {zip,sheets,strings,percentStyles};
  }
  async function parseSheet(book,sheetName,fileName) {
    const sheet=book.sheets.find(s=>s.name===sheetName);if(!sheet)throw Error('Select a worksheet.');
    const doc=await readXml(book.zip,sheet.path),sheetData=elements(doc,'sheetData')[0];
    if(!sheetData)throw Error('This worksheet has no rows.');
    const rows=elements(sheetData,'row').map(row=>{
      const values=[];for(const c of elements(row,'c')){
        const index=columnIndex(c.getAttribute('r'));if(index<0||index>255)continue;
        const type=c.getAttribute('t'),v=elements(c,'v')[0]?.textContent??'';
        let value=type==='s'?book.strings[Number(v)]??'':type==='inlineStr'?elements(c,'t').map(t=>t.textContent).join(''):v;
        if(type==='e'||type==='b')value='';
        if((!type||type==='n')&&value!==''&&Number.isFinite(Number(value))){value=Number(value);if(book.percentStyles.has(Number(c.getAttribute('s'))))value*=100;}
        values[index]=value;
      }return {number:Number(row.getAttribute('r'))||0,values};
    });
    const norm=value=>String(value??'').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
    let header=null,columns=null;
    for(const row of rows.slice(0,80)){
      const map=new Map();row.values.forEach((v,i)=>{const key=norm(v);if(key&&!map.has(key))map.set(key,i);});
      const first=map.get('FIRSTNAME'),last=map.get('LASTNAME'),department=map.get('DEPARTMENT')??map.get('DEPARTMENTLABORATORY');
      const questions=Array.from({length:20},(_,i)=>map.get('Q'+(i+1))??map.get('Q'+String(i+1).padStart(2,'0'))??map.get('QUESTION'+(i+1)));
      if(first!==undefined&&last!==undefined&&department!==undefined&&questions.every(i=>i!==undefined)){header=row;columns={first,last,department,college:map.get('COLLEGE')??map.get('COLLEGEINSTITUTE')??map.get('COLLEGEDOMAIN'),questions,overall:map.get('OVERALL')??map.get('AVERAGE')??map.get('AVERAGESCORE')};break;}
    }
    if(!header)throw Error('This worksheet needs First Name, Last Name, Department and Q1–Q20 column headers.');
    const metadata=rows.filter(row=>row.number<=header.number).flatMap(row=>row.values.filter(v=>typeof v==='string')).join(' ');
    const inferred=rows.filter(row=>row.number<header.number).flatMap(row=>row.values).find(v=>typeof v==='string'&&/^(college\s+of|institute\s+of)\s+/i.test(v.trim()));
    const records=[],issues=[];
    for(const row of rows.filter(r=>r.number>header.number)){
      const first=String(row.values[columns.first]??'').trim(),last=String(row.values[columns.last]??'').trim(),department=String(row.values[columns.department]??'').trim();
      const raw=columns.questions.map(i=>row.values[i]??'');
      if(!first&&!last)continue;
      if(!raw.some(v=>v!==''))continue;
      const scores=raw.map(v=>{if(v===''||v===null||v===undefined)return null;const n=typeof v==='number'?v:Number(String(v).trim());return Number.isFinite(n)&&n>=0&&n<=100?n:null;});
      const college=columns.college===undefined?'':String(row.values[columns.college]??'').trim();
      records.push({page:0,source_sheet:sheet.name,source_row:row.number,first_name:first,last_name:last,department,college,scores,raw:raw.map(String),overall:columns.overall===undefined?'':String(row.values[columns.overall]??''),score_notes:scores.map((v,i)=>v===null?`Check the workbook value: ${raw[i]||'blank'}.`:''),score_suggestions:Array(20).fill(null),overall_mismatch:false});
      if(records.length>5000)throw Error('This worksheet has more than 5,000 faculty rows. Split it into smaller workbooks.');
    }
    if(!records.length)throw Error('No faculty records were found beneath the worksheet headers.');
    const period=periodOf(`${fileName} ${metadata}`);if(period.ambiguous)issues.push('Multiple reporting periods were found. Select the correct academic year and semester.');
    return {records,issues,year:period.year,semester:period.semester,hasCollegeColumn:columns.college!==undefined,inferredCollege:typeof inferred==='string'?inferred.trim():''};
  }
  global.TerExcelParser={open,parseSheet};
})(window);
