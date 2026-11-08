/* Extract the positioned text layer of the TER department report template. */
(function (global) {
  'use strict';
  function linesOf(items) {
    const lines=[];
    for (const item of items) {
      if (!item.str || !item.str.trim() || !item.transform) continue;
      const y=item.transform[5]; let line=lines.find(l=>Math.abs(l.y-y)<4);
      if (!line) { line={y,items:[]}; lines.push(line); }
      line.items.push({text:item.str.trim(), x:item.transform[4], center:item.transform[4]+(item.width||0)/2});
    }
    return lines.sort((a,b)=>b.y-a.y).map(line=>({...line,items:line.items.sort((a,b)=>a.x-b.x),text:line.items.sort((a,b)=>a.x-b.x).map(i=>i.text).join(' ')}));
  }
  function scoreReading(raw) {
    const value=String(raw||'').trim();
    if(/^\d{1,3}(?:\.\d{1,2})?$/.test(value)&&Number(value)<=100)return {value:Number(value),note:'',suggestion:null};
    const separated=value.match(/^(\d{1,3})\s*[., _-]\s*(\d{2})$/);
    if(separated){const candidate=Number(separated[1]+'.'+separated[2]);if(candidate<=100)return {value:candidate,note:`Decimal interpreted from “${value}”; verify against the PDF.`,suggestion:null};}
    if(/^\d{3,4}$/.test(value)){const candidate=Number(value.slice(0,-2)+'.'+value.slice(-2));if(candidate<=100)return {value:null,note:'Decimal point may be missing; verify against the PDF.',suggestion:candidate};}
    return {value:null,note:'Could not read this score; check the PDF.',suggestion:null};
  }
  function parsePage(items, pageNumber) {
    const lines=linesOf(items), issues=[];
    const header=lines.find(l=>/last\s*na/i.test(l.text)&&/first\s*name/i.test(l.text)&&/department/i.test(l.text));
    const years=new Set(), semesters=new Set();
    for (const line of lines) {
      if (/\b(?:school\s*year|academic\s*year|[as]\.?\s*y\.?)\b/i.test(line.text)) {
        for (const match of line.text.matchAll(/\b(20\d{2})\s*[-–—/]\s*(20\d{2})\b/g)) {
          if (Number(match[2])===Number(match[1])+1) years.add(match[1]+'-'+match[2]);
        }
      }
      const term=line.text.match(/\b(first|second|1st|2nd)\s+semester\b/i)||line.text.match(/\bsemester\s*[:.\-]?\s*(first|second|1st|2nd|1|2)\b/i);
      if(term) semesters.add(/^(first|1st|1)$/i.test(term[1])?'first':'second');
    }
    const year=years.size===1?[...years][0]:null, semester=semesters.size===1?[...semesters][0]:null;
    if(years.size>1||semesters.size>1) issues.push(`Page ${pageNumber}: the reporting period is ambiguous; check the original.`);
    if (!header) return {records:[],issues:[...issues,`Page ${pageNumber}: table header could not be recognised. Check this page in the PDF.`],year,semester};
    const h=header.items, dept=h.findIndex(i=>/^department$/i.test(i.text)), overall=h.findIndex(i=>/^[o0]verall$/i.test(i.text));
    if (dept!==2 || overall!==23 || h.length<24) return {records:[],issues:[...issues,`Page ${pageNumber}: the 20 score columns could not be identified reliably. Check this page in the PDF.`],year,semester};
    const centers=h.slice(0,24).map(i=>i.center);
    if (centers.some((v,i)=>i && v<=centers[i-1])) return {records:[],issues:[...issues,`Page ${pageNumber}: column positions are ambiguous.`],year,semester};
    const boundaries=centers.slice(0,-1).map((c,i)=>(c+centers[i+1])/2);
    const records=[];
    for (const line of lines.filter(l=>l.y<header.y-4)) {
      const cells=Array.from({length:24},()=>[]);
      for (const item of line.items) {
        let col=boundaries.findIndex(b=>item.center<b); if (col<0) col=23;
        if (item.center>centers[23]+18) continue;
        cells[col].push(item.text);
      }
      const values=cells.map(c=>c.join(' ').trim());
      if (/^(average|page\b)/i.test(values.slice(0,3).join(' ').trim())) continue;
      const first=values[1],last=values[0], deptValue=values[2];
      const count=values.slice(3,23).filter(Boolean).length;
      if (!first && !last && !deptValue) continue;
      if (!first && !last && count<10) continue;
      if (count<10) { if (first||last) issues.push(`Page ${pageNumber}: an incomplete row could not be read: ${last} ${first}.`); continue; }
      const raw=values.slice(3,23);
      const readings=raw.map(scoreReading),scores=readings.map(r=>r.value),overall=scoreReading(values[23]).value;
      const calculated=scores.every(v=>v!==null)?scores.reduce((a,b)=>a+b,0)/scores.length:null;
      const overallMismatch=overall!==null&&calculated!==null&&Math.abs(calculated-overall)>0.03;
      records.push({page:pageNumber,first_name:first,last_name:last,department:deptValue,scores,raw,overall:values[23],score_notes:readings.map(r=>r.note),score_suggestions:readings.map(r=>r.suggestion),overall_mismatch:overallMismatch});
    }
    if (!records.length) issues.push(`Page ${pageNumber}: no faculty rows were recognised. Check this page in the PDF.`);
    return {records,issues,year,semester};
  }
  const api={parsePage};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else global.TerPdfParser=api;
})(typeof window!=='undefined'?window:globalThis);
