(function(){
  'use strict';
  const xml=value=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const html=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const mean=values=>values.reduce((a,b)=>a+Number(b),0)/values.length;
  const score=r=>mean(r.scores);
  const fmt=n=>Number(n).toFixed(2);
  function rank(items){
    const sorted=items.map(item=>({...item,rounded:Number(fmt(item.value))})).sort((a,b)=>b.rounded-a.rounded||String(a.name).localeCompare(String(b.name)));
    let prior=null,position=0;return sorted.map((item,i)=>{if(item.rounded!==prior)position=i+1;prior=item.rounded;return {...item,rank:position};});
  }
  function group(records,kind){
    const map=new Map();for(const r of records){const key=kind==='college'?JSON.stringify([r.college]):JSON.stringify([r.college,r.department]);if(!map.has(key))map.set(key,[]);map.get(key).push(r);}
    return [...map].map(([key,members])=>{const parts=JSON.parse(key);return {key,name:parts[parts.length-1],college:parts[0],members,value:mean(members.map(score))};});
  }
  function previousPeriod(period,periods){
    const y=String(period?.school_year||'').match(/^(\d{4})-(\d{4})$/);if(!y||Number(y[2])!==Number(y[1])+1)return null;
    const semester=String(period.semester||'').toLowerCase();let year,pattern;
    if(/\b(second|2nd|2)\b/.test(semester)){year=period.school_year;pattern=/\b(first|1st|1)\b/i;}
    else if(/\b(first|1st|1)\b/.test(semester)){year=(Number(y[1])-1)+'-'+y[1];pattern=/\b(second|2nd|2)\b/i;}
    else return null;
    const matches=periods.filter(p=>p.school_year===year&&pattern.test(p.semester));return matches.length===1?matches[0]:null;
  }
  function filteredPrior(data,filter,period){
    if(!period)return [];const search=(filter.search||'').toLowerCase();
    return data.records.filter(r=>Number(r.period_id)===Number(period.id)&&(!filter.college||r.college===filter.college)&&(!filter.department||r.department===filter.department)&&(!search||(r.first_name+' '+r.last_name).toLowerCase().includes(search)));
  }
  function makeModel(data,filter,records,includeAppendix){
    if(filter.period==='all')return makeComparisonModel(data,filter,records);
    const period=data.periods.find(p=>Number(p.id)===Number(filter.period));
    if(!period||!records.length)throw Error('No faculty records match the applied filters. Choose filters that return records before generating a report.');
    const valid=r=>Array.isArray(r.scores)&&r.scores.length===data.questions.length&&!r.scores.some(v=>v===null||v===''||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>100);
    if(!Array.isArray(data.questions)||!data.questions.length||records.some(r=>!valid(r)))throw Error('The selected records have missing or invalid question scores. Review them in Manage Data before generating the report.');
    const previous=previousPeriod(period,data.periods), priorRecords=filteredPrior(data,filter,previous), priorIncomplete=priorRecords.some(r=>!valid(r)),prior=priorIncomplete?[]:priorRecords;
    const college=rank(group(records,'college')),departments=rank(group(records,'department'));
    const oldColleges=new Map(group(prior,'college').map(g=>[g.key,g.value])),oldDepartments=new Map(group(prior,'department').map(g=>[g.key,g.value]));
    const faculty=rank(records.map(r=>({name:r.last_name+', '+r.first_name,college:r.college,department:r.department,value:score(r)})));
    const questions=rank(data.questions.map((q,i)=>({name:'Q'+Number(q.question_number),number:Number(q.question_number),text:q.question_text,value:mean(records.map(r=>Number(r.scores[i])))})));
    const sorted=records.map(score).sort((a,b)=>a-b),m=sorted.length%2?sorted[(sorted.length-1)/2]:(sorted[sorted.length/2-1]+sorted[sorted.length/2])/2,overall=mean(sorted),under=sorted.filter(n=>n<85).length,atLeast95=sorted.filter(n=>n>=95).length;
    const scope=[filter.college||'All colleges and institutes',filter.department||'All departments',filter.search?'Faculty name contains “'+filter.search+'”':''].filter(Boolean).join(' · ');
    const previousLabel=previous?previous.semester+' · SY '+previous.school_year+(priorIncomplete?' (records contain invalid scores; comparison unavailable)':''):'No preceding reporting period available';
    const sections=[];
    const paragraph=text=>({type:'paragraph',text}), heading=text=>({type:'heading',text}), table=(caption,headers,rows,widths)=>({type:'table',caption,headers,rows,widths});
    sections.push(paragraph(`This report summarizes ${records.length} faculty ${records.length===1?'record':'records'} across ${college.length} ${college.length===1?'college or institute':'colleges or institutes'} and ${departments.length} ${departments.length===1?'department':'departments'} for ${period.semester}, SY ${period.school_year}. The average faculty rating is ${fmt(overall)} out of 100; the median is ${fmt(m)}. ${under} ${under===1?'faculty member scored':'faculty members scored'} below the 85.00 passing score.`));
    sections.push(paragraph('Scope: '+scope+'.'));
    sections.push(paragraph('Question score highlights: green marks the highest scores and red marks the lowest scores in each question table. Tied scores share the same highlight; small tables may have fewer than three highlighted scores at each end.'));
    sections.push(heading('College Rankings'));
    sections.push(paragraph(college.length===1?`${college[0].name} has an average rating of ${fmt(college[0].value)}.`:`The highest college or institute average is ${fmt(college[0].value)} (${college[0].name}); the lowest is ${fmt(college[college.length-1].value)} (${college[college.length-1].name}).`));
    sections.push(table('Table 1. Average Ratings and Rankings of Colleges and Institutes',['Rank','College or Institute','Departments','Faculty','Average','Previous'],college.map(g=>[g.rank,g.name,new Set(g.members.map(r=>r.department)).size,g.members.length,fmt(g.value),oldColleges.has(g.key)?fmt(oldColleges.get(g.key)):'—']),[8,34,16,10,16,16]));
    sections.push(heading('Department Rankings'));
    sections.push(paragraph(departments.length===1?`${departments[0].name} has an average rating of ${fmt(departments[0].value)}.`:`The highest department average is ${fmt(departments[0].value)} (${departments[0].name}); the lowest is ${fmt(departments[departments.length-1].value)} (${departments[departments.length-1].name}).`));
    sections.push(table('Table 2. Average Ratings and Rankings of Departments',['Rank','Department','College or Institute','Faculty','Average','Previous'],departments.map(g=>[g.rank,g.name,g.college,g.members.length,fmt(g.value),oldDepartments.has(g.key)?fmt(oldDepartments.get(g.key)):'—']),[8,30,29,11,11,11]));
    sections.push(paragraph('Previous rating: '+previousLabel+'. A dash indicates that no matching previous-period records are available. Prior-period group averages use records matching the same applied filters; changes in group membership may affect comparisons.'));
    sections.push(heading('Faculty Rankings'));
    sections.push(paragraph(`${atLeast95} of ${records.length} faculty records (${fmt(atLeast95/records.length*100)}%) have an average of at least 95.00. The highest rating is ${fmt(faculty[0].value)} and the lowest is ${fmt(faculty[faculty.length-1].value)}.`));
    sections.push(table('Table 3. Ratings and Rankings of Faculty Members',['Rank','Faculty Member','College or Institute','Department','Rating'],faculty.map(f=>[f.rank,f.name,f.college,f.department,fmt(f.value)]),[8,25,25,29,13]));
    sections.push(heading('Question Ratings and Rankings'));
    sections.push(paragraph(`The highest question average is ${questions[0].name} at ${fmt(questions[0].value)}; the lowest is ${questions[questions.length-1].name} at ${fmt(questions[questions.length-1].value)}. Each question average is calculated across the matching faculty records.`));
    sections.push(table('Table 4. Average Ratings and Rankings of Teaching Efficiency Rating Questions',['Code','Question','Rating','Rank'],[...questions].sort((a,b)=>a.number-b.number).map(q=>[q.name,q.text,fmt(q.value),q.rank]),[10,68,12,10]));
    sections.push(heading('Recommendations'));
    const lowest=[...questions].sort((a,b)=>a.value-b.value||a.number-b.number).slice(0,3);
    sections.push(paragraph('Review the lowest-scoring questions '+lowest.map(q=>q.name+' ('+fmt(q.value)+')').join(', ')+' with the relevant faculty and academic units. Use the results to identify practical improvements and monitor subsequent reporting periods.'));
    sections.push(paragraph('Method: Each faculty member contributes equally to college, department, and question averages. Faculty averages give equal weight to all questions. Rankings use the displayed two-decimal ratings; tied ratings share a rank and the next rank is skipped. Values may differ slightly from published reports because source scores are rounded.'));
    if(includeAppendix){
      sections.push(heading('Appendix: Question Scores by College and Department'));
      for(const c of college){
        const unitTables=[{label:c.name+' — Overall College or Institute',members:c.members},...departments.filter(d=>d.college===c.name).sort((a,b)=>a.name.localeCompare(b.name)).map(d=>({label:d.name+' — '+c.name,members:d.members}))];
        for(const unit of unitTables){const qs=rank(data.questions.map((q,i)=>({name:'Q'+Number(q.question_number),number:Number(q.question_number),text:q.question_text,value:mean(unit.members.map(r=>Number(r.scores[i])))})));sections.push(heading(unit.label));sections.push(table('Question Averages · '+unit.members.length+' faculty',['Code','Question','Rating','Rank'],qs.sort((a,b)=>a.number-b.number).map(q=>[q.name,q.text,fmt(q.value),q.rank]),[10,68,12,10]));}
      }
    }
    return {title:'Faculty Teaching Performance Report Based on Student Evaluation',subtitle:period.semester+' · SY '+period.school_year,scope,sections};
  }
  function makeComparisonModel(data,filter,records){
    if(!records.length)throw Error('No faculty records match the applied filters.');
    const valid=r=>Array.isArray(r.scores)&&r.scores.length===data.questions.length&&r.scores.every(v=>v!==null&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100);
    if(!data.questions?.length||records.some(r=>!valid(r)))throw Error('The selected records have missing or invalid question scores. Review them in Manage Data before generating the report.');
    const order=s=>/first|1st|^1$/i.test(s)?1:/second|2nd|^2$/i.test(s)?2:3;
    const periods=[...data.periods].sort((a,b)=>String(a.school_year).localeCompare(String(b.school_year))||order(a.semester)-order(b.semester));
    const periodName=p=>p.semester+' · SY '+p.school_year;
    const sections=[{type:'paragraph',text:'Scope: '+[filter.college||'All colleges and institutes',filter.department||'All departments',filter.search?'Faculty name contains “'+filter.search+'”':''].filter(Boolean).join(' · ')+'. Each average gives equal weight to matching faculty records in that reporting period. A dash indicates no records; changes in faculty membership can affect comparisons.'}];
    const periodRows=periods.map(p=>{const members=records.filter(r=>Number(r.period_id)===Number(p.id));return [periodName(p),members.length,members.length?fmt(mean(members.map(score))):'—'];});
    sections.push({type:'table',caption:'Average Rating by Reporting Period',headers:['Reporting Period','Faculty Records','Average'],rows:periodRows,widths:[55,22,23]});
    for(const kind of ['college','department']){
      const names=group(records,kind).sort((a,b)=>a.name.localeCompare(b.name)||a.college.localeCompare(b.college));let rows=[];
      for(const item of names){let previous=null;for(const p of periods){const members=item.members.filter(r=>Number(r.period_id)===Number(p.id)),value=members.length?mean(members.map(score)):null;rows.push([kind==='department'?item.name+' — '+item.college:item.name,periodName(p),members.length,value===null?'—':fmt(value),value===null||previous===null?'—':(value-previous>=0?'+':'')+fmt(value-previous)]);previous=value;}}
      sections.push({type:'table',caption:(kind==='college'?'College / Institute':'Department')+' Comparison by Reporting Period',headers:[kind==='college'?'College or Institute':'Department','Reporting Period','Faculty Records','Average','Change'],rows,widths:[34,30,12,12,12]});
    }
    const qrows=[];for(let i=0;i<data.questions.length;i++){let previous=null;for(const p of periods){const members=records.filter(r=>Number(r.period_id)===Number(p.id)),value=members.length?mean(members.map(r=>r.scores[i])):null;qrows.push(['Q'+Number(data.questions[i].question_number)+' · '+data.questions[i].question_text,periodName(p),value===null?'—':fmt(value),value===null||previous===null?'—':(value-previous>=0?'+':'')+fmt(value-previous)]);previous=value;}}
    sections.push({type:'table',caption:'Question Scores by Reporting Period',headers:['Question','Reporting Period','Average','Change'],rows:qrows,widths:[47,29,12,12]});
    sections.push({type:'paragraph',text:'Change is measured in score points from the immediately preceding reporting period; it is unavailable when either period has no records. Values may differ slightly from published reports because source scores are rounded.'});
    return {title:'Teaching Efficiency Rating Comparison Report',subtitle:'All Reporting Periods',sections};
  }
  function reportBrand(){return '<div class="ter-report-brand"><img class="ter-report-seal" src="img/ter-report-seal.png" width="68" height="68" alt="Mindanao State University seal"><div><img class="ter-report-wordmark" src="img/ter-report-wordmark.png" width="260" height="87" alt="Mindanao State University General Santos"><div>Office of Monitoring and Evaluation</div></div></div>';}
  function numericColumn(header){return ['Rank','Departments','Faculty','Faculty Records','Average','Previous','Rating','Change'].includes(header);}
  function scoreHighlights(section){
    const column=section.headers.includes('Question')?section.headers.indexOf('Rating'):-1;
    if(column<0)return {column,classes:[]};
    const values=section.rows.map(row=>row[column]).filter(value=>value!==null&&value!==''&&Number.isFinite(Number(value))).map(Number);
    const distinct=[...new Set(values)].sort((a,b)=>a-b),count=Math.min(3,Math.floor(distinct.length/2));
    const low=new Set(distinct.slice(0,count)),high=new Set(count?distinct.slice(-count):[]);
    return {column,classes:section.rows.map(row=>{const value=row[column];if(value===null||value===''||!Number.isFinite(Number(value)))return '';return high.has(Number(value))?'high':low.has(Number(value))?'low':'';})};
  }
  function htmlReport(model,withBrand=true){
    return '<article class="ter-report-document"><header>'+(withBrand?reportBrand():'')+'<h1>'+html(model.title)+'</h1><p class="ter-report-subtitle">'+html(model.subtitle)+'</p></header>'+model.sections.map(section=>{
      if(section.type==='heading')return '<h2>'+html(section.text)+'</h2>';
      if(section.type==='paragraph')return '<p>'+html(section.text)+'</p>';
      const highlights=scoreHighlights(section);
      return '<section><h3>'+html(section.caption)+'</h3><table><colgroup>'+section.widths.map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup><thead><tr>'+section.headers.map(h=>'<th scope="col">'+html(h)+'</th>').join('')+'</tr></thead><tbody>'+section.rows.map((row,j)=>'<tr>'+row.map((cell,i)=>{const classes=[numericColumn(section.headers[i])?'ter-report-number':'',i===highlights.column&&highlights.classes[j]?'ter-report-score-'+highlights.classes[j]:''].filter(Boolean);return '<td'+(classes.length?' class="'+classes.join(' ')+'"':'')+'>'+html(cell)+'</td>';}).join('')+'</tr>').join('')+'</tbody></table></section>';
    }).join('')+'</article>';
  }
  function wordRun(text,{bold=false,size=22}={}){return '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="'+size+'"/>'+(bold?'<w:b/>':'')+'</w:rPr><w:t xml:space="preserve">'+xml(text)+'</w:t></w:r>';}
  function wordParagraph(text,{bold=false,size=22,center=false,keep=false,after=140}={}){return '<w:p><w:pPr>'+(center?'<w:jc w:val="center"/>':'')+(keep?'<w:keepNext/>':'')+'<w:spacing w:after="'+after+'" w:line="260" w:lineRule="auto"/></w:pPr>'+wordRun(text,{bold,size})+'</w:p>';}
  function wordTable(section){
    const widths=section.widths.map(w=>Math.round(w*90)),highlights=scoreHighlights(section),row=(cells,header,j)=>'<w:tr><w:trPr><w:cantSplit/>'+(header?'<w:tblHeader/>':'')+'</w:trPr>'+cells.map((value,i)=>{const highlight=!header&&i===highlights.column?highlights.classes[j]:'';const fill=header?'EAEAEA':highlight==='high'?'D9EAD3':highlight==='low'?'F4CCCC':'';return '<w:tc><w:tcPr><w:tcW w:w="'+widths[i]+'" w:type="dxa"/>'+(fill?'<w:shd w:fill="'+fill+'"/>':'')+'</w:tcPr>'+wordParagraph(String(value),{bold:header,size:19,center:header||numericColumn(section.headers[i]),after:30})+'</w:tc>';}).join('')+'</w:tr>';
    return wordParagraph(section.caption,{bold:true,size:21,keep:true,after:90})+'<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(n=>'<w:'+n+' w:val="single" w:sz="4" w:color="BDBDBD"/>').join('')+'</w:tblBorders><w:tblCellMar><w:top w:w="55" w:type="dxa"/><w:left w:w="65" w:type="dxa"/><w:bottom w:w="55" w:type="dxa"/><w:right w:w="65" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+row(section.headers,true)+section.rows.map((cells,j)=>row(cells,false,j)).join('')+'</w:tbl>'+wordParagraph('',{after:100});
  }
  function wordBody(model){
    return wordParagraph(model.title,{bold:true,size:28,center:true,keep:true,after:40})+wordParagraph(model.subtitle,{bold:true,size:24,center:true,keep:true,after:180})+model.sections.map(section=>section.type==='heading'?wordParagraph(section.text,{bold:true,size:24,keep:true,after:100}):section.type==='paragraph'?wordParagraph(section.text):wordTable(section)).join('');
  }
  let dependencies;
  function loadScript(src){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL(src,document.baseURI).href;script.onload=resolve;script.onerror=()=>reject(Error('Could not load '+src+'. Check that the website files have been uploaded.'));document.head.append(script);});}
  function loadDependencies(){if(!dependencies)dependencies=(async()=>{if(!window.JSZip)await loadScript('vendor/jszip/jszip.min.js');if(!window.OME_TER_REPORT_TEMPLATE_1)await loadScript('js/ter-report-template-1.js?v=20261108-v1');if(!window.OME_TER_REPORT_TEMPLATE_2)await loadScript('js/ter-report-template-2.js?v=20261108-v1');})().catch(e=>{dependencies=null;throw e;});return dependencies;}
  async function downloadWord(model){
    await loadDependencies();const zip=await window.JSZip.loadAsync(window.OME_TER_REPORT_TEMPLATE_1+window.OME_TER_REPORT_TEMPLATE_2,{base64:true});
    let doc=await zip.file('word/document.xml').async('string');const section=doc.match(/<w:sectPr\b[\s\S]*?<\/w:sectPr>/);
    if(!section)throw Error('The report template is invalid. Please upload the report template file again.');
    const sectionXml=section[0].replace(/w:bottom="\d+"/,'w:bottom="1440"');
    doc=doc.replace(/<w:body>[\s\S]*?<\/w:body>/,()=>'<w:body>'+wordBody(model)+sectionXml+'</w:body>');
    zip.file('word/document.xml',doc);const blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE',compressionOptions:{level:6}});
    const link=document.createElement('a'),url=URL.createObjectURL(blob);link.href=url;link.download='Teaching-Efficiency-Rating-Summary-Report.docx';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  function ensureReportStyles(){
    if(document.getElementById('ter-report-component-styles'))return;
    const style=document.createElement('style');style.id='ter-report-component-styles';
    style.textContent=`
      html:has(#ter-report-dialog:modal){overflow:hidden;overscroll-behavior:none}
      #ter-report-dialog{box-sizing:border-box;width:min(720px,calc(100vw - 24px));max-width:none;max-height:92dvh;padding:0;border:1px solid #e5d8e2;border-radius:14px;background:#fff;color:#17131a;box-shadow:0 15px 55px #22061c55}
      #ter-report-dialog::backdrop{background:#1d0b1bb3}
      #ter-report-dialog *{box-sizing:border-box}
      #ter-report-dialog .ter-report-dialog-head,#ter-report-dialog .ter-report-dialog-tools{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding:16px 22px;border-bottom:1px solid #e5d8e2}
      #ter-report-dialog .ter-report-dialog-head h2{margin:0;color:#4d003a;font-size:1.35rem}
      #ter-report-dialog .ter-report-dialog-head p{margin:4px 0 0;color:#665e68;font-size:.9rem}
      #ter-report-dialog .ter-report-close{flex:none;width:42px;height:42px;padding:0;border:1px solid #e5d8e2;border-radius:7px;background:#fff;color:#4d003a;font-size:1.5rem;line-height:1;cursor:pointer}
      #ter-report-dialog .ter-report-dialog-tools label{display:flex;align-items:center;gap:8px;font-size:.9rem}
      #ter-report-dialog .ter-report-dialog-tools input{flex:none;width:18px;height:18px;accent-color:#720455}
      #ter-report-dialog .ter-report-dialog-tools>div{display:flex;flex-wrap:wrap;gap:8px}
      #ter-report-dialog .ter-report-dialog-tools button{min-height:44px;padding:9px 14px;border:1px solid #720455;border-radius:7px;background:#720455;color:#fff;font:inherit;font-weight:600;cursor:pointer}
      #ter-report-dialog .ter-report-dialog-tools button.ghost{background:#fff;color:#720455}
      #ter-report-dialog .ter-report-dialog-tools button:disabled{opacity:.5;cursor:not-allowed}
      #ter-report-dialog .ter-report-status{margin:0;padding:0 22px;color:#4d003a}
      #ter-report-dialog .ter-report-status:not(:empty){padding:12px 22px 16px}
      #ter-report-dialog .ter-report-preview{padding:24px;background:#f5f2f4}
      #ter-report-dialog .ter-report-document{max-width:820px;margin:auto;padding:32px;overflow-x:auto;background:#fff;color:#17131a;font:16px/1.5 Georgia,serif;box-shadow:0 3px 18px #27091f18}
      #ter-report-dialog .ter-report-brand{display:flex;align-items:center;gap:15px;padding-bottom:12px;border-bottom:3px solid #e6a52b;font:14px/1.45 Arial,sans-serif}
      #ter-report-dialog .ter-report-brand .ter-report-seal{flex:none;width:68px;height:68px;object-fit:contain}
      #ter-report-dialog .ter-report-brand .ter-report-wordmark{display:block;width:min(260px,100%);height:auto}
      #ter-report-dialog .ter-report-brand>div>div{font-style:italic;font-size:1rem}
      #ter-report-dialog .ter-report-document h1{text-align:center;font:bold 1.3rem/1.3 Georgia,serif;margin:24px 0 4px;color:#17131a}
      #ter-report-dialog .ter-report-subtitle{text-align:center;font-weight:bold}
      #ter-report-dialog .ter-report-document h2{margin:22px 0 8px;font:bold 1.15rem Georgia,serif;color:#17131a}
      #ter-report-dialog .ter-report-document h3{margin:16px 0 8px;font:bold 1rem Georgia,serif;color:#17131a}
      #ter-report-dialog .ter-report-document p{margin:10px 0}
      #ter-report-dialog .ter-report-document table{width:100%;border-collapse:collapse;font:13px/1.3 Georgia,serif;margin-bottom:18px}
      #ter-report-dialog .ter-report-document th,#ter-report-dialog .ter-report-document td{padding:6px;border:1px solid #bbb;text-align:left;vertical-align:top;text-transform:none;letter-spacing:normal;color:#17131a}
      #ter-report-dialog .ter-report-document th,#ter-report-dialog .ter-report-document td.ter-report-number{text-align:center}
      #ter-report-dialog .ter-report-document th{background:#ededed}
      #ter-report-dialog :focus-visible{outline:3px solid #ffab00;outline-offset:2px}
      @media(max-width:600px){#ter-report-dialog .ter-report-dialog-head,#ter-report-dialog .ter-report-dialog-tools{padding:14px}#ter-report-dialog .ter-report-dialog-head{flex-wrap:nowrap;align-items:start}#ter-report-dialog .ter-report-preview{padding:12px}#ter-report-dialog .ter-report-document{padding:18px}#ter-report-dialog .ter-report-document table{min-width:600px}}
    `;
    document.head.append(style);
  }
  function openReport(root,data,filter,records){
    if(root.querySelector('#ter-report-dialog'))return;
    ensureReportStyles();
    const originalFocus=document.activeElement,dialog=document.createElement('dialog');dialog.id='ter-report-dialog';dialog.className='ter-report-dialog';
    dialog.setAttribute('aria-labelledby','ter-report-dialog-title');
    dialog.innerHTML='<div class="ter-report-dialog-head"><div><h2 id="ter-report-dialog-title">Teaching Efficiency Rating Summary Report</h2><p>Based on the filters applied to the dashboard.</p></div><button type="button" class="ter-report-close" aria-label="Close report">×</button></div><div class="ter-report-dialog-tools"><label><input type="checkbox" id="ter-report-appendix" checked> Include college and department question breakdowns</label><div><button type="button" class="btn ghost" id="ter-report-print">Print / Save PDF</button><button type="button" class="btn" id="ter-report-download">Download Word</button></div></div><p class="ter-report-status" role="status" aria-live="polite"></p>';
    root.append(dialog);let model;const status=dialog.querySelector('.ter-report-status');
    function refresh(){try{model=makeModel(data,filter,records,dialog.querySelector('#ter-report-appendix').checked);status.textContent='';dialog.querySelector('#ter-report-download').disabled=false;dialog.querySelector('#ter-report-print').disabled=false;}catch(e){model=null;status.textContent=e.message;dialog.querySelector('#ter-report-download').disabled=true;dialog.querySelector('#ter-report-print').disabled=true;}}
    dialog.querySelector('#ter-report-appendix').onchange=refresh;dialog.querySelector('.ter-report-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();if(originalFocus?.isConnected)originalFocus.focus({preventScroll:true});});
    dialog.querySelector('#ter-report-download').onclick=async()=>{const button=dialog.querySelector('#ter-report-download');button.disabled=true;status.textContent='Preparing the Word report…';try{await downloadWord(model);status.textContent='The Word report is ready.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}};
    dialog.querySelector('#ter-report-print').onclick=async()=>{
      const popup=window.open('','_blank');if(!popup){status.textContent='Allow pop-ups to print this report, or download the Word version.';return;}
      popup.document.write('<!doctype html><title>Preparing report</title><p>Preparing report for printing…</p>');
      const paths=['img/ter-report-seal.png','img/ter-report-wordmark.png','img/ome-logo.png'];
      const images=await Promise.all(paths.map(async path=>{try{const response=await fetch(new URL(path,document.baseURI));if(!response.ok)throw Error('Image unavailable');const blob=await response.blob();return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});}catch(_){return new URL(path,document.baseURI).href;}}));
      if(popup.closed)return;
      const css='@page{size:A4;margin:12mm 18mm}body{font-family:Georgia,serif;color:#111;font-size:10pt}h1{text-align:center;font-size:16pt}h2{font-size:13pt;margin-top:18pt}h3{font-size:10pt;break-after:avoid}p{line-height:1.4}.ter-print-frame{width:100%;border:0;border-collapse:collapse}.ter-print-frame>thead{display:table-header-group}.ter-print-frame>tfoot{display:table-footer-group}.ter-print-frame>thead>tr>td,.ter-print-frame>tbody>tr>td,.ter-print-frame>tfoot>tr>td{border:0;padding:0}.ter-report-document table{border-collapse:collapse;width:100%;font-size:8.5pt;margin-bottom:12pt}.ter-report-document th,.ter-report-document td{border:1px solid #aaa;padding:4px;vertical-align:top}.ter-report-document thead{display:table-header-group}.ter-report-document tr{break-inside:avoid}.ter-report-brand{display:flex;align-items:center;gap:12px;border-bottom:2px solid #e6a52b;padding:4px 0 8px}.ter-report-seal{width:60px;height:60px;object-fit:contain}.ter-report-wordmark{display:block;width:180px;height:auto}.ter-report-brand div div{font:italic 10pt Arial,sans-serif}.ter-report-subtitle{text-align:center;font-weight:bold}.ter-print-footer{border-top:1px solid #555;font:8pt/1.3 Arial,sans-serif;text-align:right;padding-top:5px}.ter-print-footer img{float:left;width:70px;height:auto}';
      let content='<!doctype html><html><head><meta charset="utf-8"><base href="'+html(document.baseURI)+'"><title>Teaching Efficiency Rating Summary Report</title><style>'+css+'.ter-report-document th,.ter-report-document td.ter-report-number{text-align:center}.ter-report-score-high{background:#d9ead3!important}.ter-report-score-low{background:#f4cccc!important}.ter-report-score-high,.ter-report-score-low{print-color-adjust:exact;-webkit-print-color-adjust:exact}</style></head><body><table class="ter-print-frame"><thead><tr><td>'+reportBrand()+'</td></tr></thead><tbody><tr><td>'+htmlReport(model,false)+'</td></tr></tbody><tfoot><tr><td><div class="ter-print-footer"><img src="img/ome-logo.png" alt="OME">ome@msugensan.edu.ph<br>Mobile Number: 0968 894 6268<br>2nd Floor, Y Building, Mindanao State University – General Santos<br>Fatima, General Santos City, 9500, Philippines</div></td></tr></tfoot></table></body></html>';
      paths.forEach((path,i)=>{content=content.split('src="'+path+'"').join('src="'+html(images[i])+'"');});
      popup.document.open();popup.document.write(content);popup.document.close();
      const ready=Array.from(popup.document.images).map(img=>img.complete?Promise.resolve():new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true});}));
      Promise.race([Promise.all(ready),new Promise(resolve=>setTimeout(resolve,8000))]).then(()=>{if(!popup.closed){popup.focus();popup.print();}});
    };
    refresh();dialog.showModal();
  }
  window.TERReport={open:openReport};
})();
