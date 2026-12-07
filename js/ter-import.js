(function () {
  'use strict';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize=v=>String(v||'').trim().replace(/\s+/g,' ').toLocaleUpperCase();
  const semesterKey=v=>/^(FIRST|1ST|1)( SEMESTER)?$|^SEMESTER (FIRST|1ST|1)$/.test(normalize(v))?'first':/^(SECOND|2ND|2)( SEMESTER)?$|^SEMESTER (SECOND|2ND|2)$/.test(normalize(v))?'second':'';
  const canonicalDepartment=v=>({'AGRICULTURAL ENGINEERING':'AGRICULTURAL AND BIOSYSTEMS ENGINEERING','SCIENCE DEPT':'BIOLOGICAL SCIENCES AND ENVIRONMENTAL STUDIES'}[normalize(v)]||normalize(v));
  const nameKey=v=>normalize(v).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]/g,'').replace(/0/g,'O');
  function nameDistance(a,b) {
    if(Math.abs(a.length-b.length)>2)return 99;
    let previous=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));previous=row;}
    return previous[b.length];
  }
  let library;
  async function pdfLibrary() {
    if (!library) library=import(new URL('vendor/pdfjs/pdf.min.mjs',document.baseURI).href).then(pdf=>{pdf.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/pdf.worker.min.mjs',document.baseURI).href;return pdf;}).catch(e=>{library=null;throw e;});
    return library;
  }
  let excelLibrary;
  function excelReader() {
    if(!excelLibrary)excelLibrary=(async()=>{
      const load=src=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL(src,document.baseURI).href;script.onload=resolve;script.onerror=()=>reject(Error('The Excel reader could not be loaded. Check the uploaded website files.'));document.head.append(script);});
      if(!window.JSZip)await load('vendor/jszip/jszip.min.js');
      if(!window.TerExcelParser)await load('js/ter-excel-parser.js?v=20261108-excel-import-v1');
      return window.TerExcelParser;
    })().catch(error=>{excelLibrary=null;throw error;});
    return excelLibrary;
  }
  function mount(root, context) {
    const button=document.createElement('button');button.className='btn';button.type='button';button.textContent='Import Teaching Efficiency Rating report';root.querySelector('.ter-header-actions').append(button);
    const dialog=document.createElement('dialog');dialog.className='ter-dialog ter-import-dialog';dialog.innerHTML=`<div class="ter-import-body"><div class="ter-dialog-head"><h2>Import Teaching Efficiency Rating Report</h2><button type="button" class="ter-import-close" aria-label="Close">×</button></div><p>Extract faculty records from a Teaching Efficiency Rating report, then review them against the original before saving.</p><div class="ter-form-grid"><label>Reporting period<select class="ter-import-period" required>${context.data.periods.map(p=>`<option value="${Number(p.id)}">${esc(p.semester)} · SY ${esc(p.school_year)}</option>`).join('')}</select></label><label>College / institute<input class="ter-import-college" list="ter-import-college-list" maxlength="180" placeholder="Select or enter a college" required><datalist id="ter-import-college-list">${[...new Set(context.data.records.map(r=>r.college))].sort().map(v=>`<option value="${esc(v)}">`).join('')}</datalist></label><label>Report PDF (up to 25 MB)<input class="ter-import-file" type="file" accept="application/pdf,.pdf"></label></div><button type="button" class="btn ter-import-scan">Scan PDF</button><p class="ter-import-status" role="status" aria-live="polite"></p><div class="ter-import-review" hidden><div class="ter-import-preview"><div class="ter-import-page-tools"><strong>Original PDF</strong><button type="button" class="ter-import-prev" aria-label="Previous PDF page">&lt;</button><span class="ter-import-page-number"></span><button type="button" class="ter-import-next" aria-label="Next PDF page">&gt;</button></div><div class="ter-import-page-scroll"><canvas aria-label="Original PDF page"></canvas></div></div><div class="ter-import-issues" role="status"></div><div class="ter-import-review-head"><h3>Review Extracted Records</h3><div><button type="button" class="ter-import-select-all">Select all</button> <button type="button" class="ter-import-select-none">Select none</button></div></div><p>Open each record to check its name, college, department and 20 scores. Blank scores could not be read. Matching records are skipped, never overwritten.</p><div class="ter-import-records"></div><label class="ter-import-confirm"><input type="checkbox" class="ter-import-reviewed"> I have checked the selected records against the original PDF.</label><p class="ter-import-error" role="alert"></p><div class="ter-dialog-actions"><button type="button" class="ter-import-close">Cancel</button><button type="button" class="btn ter-import-save">Save selected records</button></div></div></div>`;
    root.append(dialog);
    const find=s=>dialog.querySelector(s), status=find('.ter-import-status'), review=find('.ter-import-review'), error=find('.ter-import-error');
    const oldPeriod=find('.ter-import-period').closest('label');
    const yearField=document.createElement('label');yearField.innerHTML='Academic year<input class="ter-import-year" placeholder="e.g. 2025-2026" maxlength="9" inputmode="numeric">';
    const semesterField=document.createElement('label');semesterField.innerHTML='Semester<select class="ter-import-semester"><option value="">Select semester</option><option value="first">First Semester</option><option value="second">Second Semester</option></select>';
    oldPeriod.replaceWith(yearField,semesterField);
    const fileInput=find('.ter-import-file'),fileLabel=fileInput.closest('label');
    fileLabel.classList.add('ter-import-dropzone');
    fileInput.accept='.pdf,application/pdf,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    fileLabel.innerHTML='<span class="ter-import-drop-title">Drop a PDF or Excel workbook here, or choose a file</span><span class="ter-import-drop-hint">PDF or .xlsx · up to 25 MB</span>';
    fileLabel.append(fileInput);
    const fileName=document.createElement('span');fileName.className='ter-import-file-name';fileName.textContent='No file selected';fileLabel.append(fileName);
    const sheetField=document.createElement('label');sheetField.className='ter-import-sheet-field';sheetField.hidden=true;sheetField.innerHTML='Worksheet<select class="ter-import-sheet"></select>';fileLabel.after(sheetField);
    const excelPreview=document.createElement('div');excelPreview.className='ter-import-excel-preview ter-import-preview';excelPreview.hidden=true;find('.ter-import-preview').after(excelPreview);
    find('.ter-import-scan').textContent='Scan file';
    find('.ter-import-reviewed').parentElement.lastChild.textContent=' I have checked the selected records against the original file.';
    for(const type of ['dragenter','dragover'])fileLabel.addEventListener(type,event=>{event.preventDefault();if(!fileInput.disabled){event.dataTransfer.dropEffect='copy';fileLabel.classList.add('is-dragover');}});
    for(const type of ['dragleave','drop'])fileLabel.addEventListener(type,event=>{event.preventDefault();fileLabel.classList.remove('is-dragover');});
    fileLabel.addEventListener('drop',event=>{if(fileInput.disabled)return;const files=event.dataTransfer.files;if(files.length!==1){review.hidden=true;find('.ter-import-reviewed').checked=false;status.textContent='Drop one file at a time.';return;}fileInput.files=files;fileInput.dispatchEvent(new Event('change',{bubbles:true}));});
    const periodNote=document.createElement('p');periodNote.className='ter-import-period-note small';periodNote.setAttribute('role','status');find('.ter-import-scan').before(periodNote);
    const caution=document.createElement('p');caution.className='ter-import-warning';caution.textContent='A scanned PDF can misread names or numbers even when they look valid. Compare every selected value with the original page.';find('.ter-import-records').before(caution);
    let pdf=null, workbook=null, workbookFile=null, excelHasCollege=false, sourceType='pdf', parsed=[], currentPage=1, pageResults=[], rendering=0, renderTask=null, detectedYear='', detectedSemester='', previewZoom=1;
    const previewTools=find('.ter-import-page-tools');
    previewTools.insertAdjacentHTML('beforeend','<div class="ter-preview-zoom"><button type="button" class="ter-zoom-out" aria-label="Zoom out PDF">−</button><span class="ter-zoom-label" aria-live="polite">100%</span><button type="button" class="ter-zoom-in" aria-label="Zoom in PDF">+</button></div>');
    find('.ter-import-college').addEventListener('change',()=>{if(!review.hidden){review.hidden=true;find('.ter-import-reviewed').checked=false;status.textContent='College changed. Scan the PDF again before saving.';}});
    fileInput.addEventListener('change',()=>{
      fileName.textContent=fileInput.files[0]?.name||'No file selected';
      workbook=null;workbookFile=null;sheetField.hidden=true;find('.ter-import-sheet').innerHTML='';find('.ter-import-college').disabled=false;
      for(const field of [find('.ter-import-year'),find('.ter-import-semester'),find('.ter-import-college')]){if(field.dataset.detectedValue&&field.value===field.dataset.detectedValue)field.value='';delete field.dataset.detectedValue;}
      detectedYear='';detectedSemester='';
      if(fileInput.files.length)find('.ter-import-scan').click();else{review.hidden=true;status.textContent='';periodNote.textContent='';}
    });
    find('.ter-import-sheet').addEventListener('change',()=>{
      for(const field of [find('.ter-import-year'),find('.ter-import-semester'),find('.ter-import-college')]){if(field.dataset.detectedValue&&field.value===field.dataset.detectedValue)field.value='';delete field.dataset.detectedValue;}
      find('.ter-import-scan').click();
    });
    function updatePeriodNote() {
      const year=find('.ter-import-year').value.trim(), sem=find('.ter-import-semester').value;
      const detected=detectedYear && detectedSemester ? `${detectedSemester==='first'?'First':'Second'} Semester · AY ${detectedYear}` : 'not fully recognised';
      const mismatch=(detectedYear&&year&&year!==detectedYear)||(detectedSemester&&sem&&sem!==detectedSemester);
      const matches=context.data.periods.filter(p=>p.school_year===year&&semesterKey(p.semester)===sem);
      periodNote.textContent=`Detected in file: ${detected}. ${mismatch?'The selected period differs; verify it against the original. ':''}${year&&sem?(matches.length>1?'Multiple matching periods exist; resolve them before importing.':matches.length?'The existing period will be used.':'A new period will be created when records are saved.'): 'Enter the missing reporting period before saving.'} Matching records are checked again when saving.`;
      find('.ter-import-reviewed').checked=false;
    }
    for(const field of [find('.ter-import-year'),find('.ter-import-semester')]) field.addEventListener('input',updatePeriodNote);
    review.addEventListener('input',e=>{if(!e.target.matches('.ter-import-reviewed'))find('.ter-import-reviewed').checked=false;});
    button.onclick=()=>dialog.showModal();
    dialog.querySelectorAll('.ter-import-close').forEach(b=>b.onclick=()=>dialog.close());
    async function showPage(n) {
      if(!pdf)return; currentPage=Math.max(1,Math.min(pdf.numPages,n));const ticket=++rendering;
      find('.ter-import-page-number').textContent=`Page ${currentPage} of ${pdf.numPages}`;
      find('.ter-import-prev').disabled=currentPage===1;find('.ter-import-next').disabled=currentPage===pdf.numPages;
      if(renderTask){renderTask.cancel();await renderTask.promise.catch(()=>{});renderTask=null;}
      const page=await pdf.getPage(currentPage),base=page.getViewport({scale:1}),baseWidth=Math.max(900,Math.min(1300,base.width*1.4)),displayWidth=Math.round(baseWidth*previewZoom);
      const viewport=page.getViewport({scale:displayWidth*Math.min(window.devicePixelRatio||1,1.5)/base.width});if(ticket!==rendering)return;
      const canvas=find('canvas');canvas.width=viewport.width;canvas.height=viewport.height;canvas.style.width=displayWidth+'px';
      renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport});
      try {await renderTask.promise;} catch(e) {if(e.name!=='RenderingCancelledException')throw e;}
    }
    find('.ter-import-prev').onclick=()=>showPage(currentPage-1).catch(e=>status.textContent='Could not render PDF page: '+e.message);
    find('.ter-import-next').onclick=()=>showPage(currentPage+1).catch(e=>status.textContent='Could not render PDF page: '+e.message);
    function setPreviewZoom(value) {
      previewZoom=Math.max(1,Math.min(2.5,value));find('.ter-zoom-label').textContent=Math.round(previewZoom*100)+'%';
      find('.ter-zoom-out').disabled=previewZoom<=1;find('.ter-zoom-in').disabled=previewZoom>=2.5;
      showPage(currentPage).catch(e=>status.textContent='Could not render PDF page: '+e.message);
    }
    find('.ter-zoom-out').disabled=true;
    find('.ter-zoom-out').onclick=()=>setPreviewZoom(previewZoom-.25);
    find('.ter-zoom-in').onclick=()=>setPreviewZoom(previewZoom+.25);
    function savedNameSuggestion(record,college) {
      const first=nameKey(record.first_name),last=nameKey(record.last_name);
      if(first.length<3||last.length<3)return null;
      const names=new Map();
      for(const saved of context.data.records){
        if(college&&normalize(saved.college)!==college)continue;
        const f=nameKey(saved.first_name),l=nameKey(saved.last_name),key=l+'\u0000'+f;
        if(f===first&&l===last)return null;
        if(f.length<3||l.length<3||names.has(key))continue;
        const fd=nameDistance(first,f),ld=nameDistance(last,l);
        if(fd<=2&&ld<=2&&fd+ld<=3)names.set(key,{first_name:saved.first_name,last_name:saved.last_name,distance:fd+ld});
      }
      const matches=[...names.values()].sort((a,b)=>a.distance-b.distance);
      return matches.length&&(!matches[1]||matches[0].distance<matches[1].distance)?matches[0]:null;
    }
    function redrawRecords() {
      const year=find('.ter-import-year').value.trim(), semester=find('.ter-import-semester').value;
      const match=context.data.periods.find(p=>p.school_year===year&&semesterKey(p.semester)===semester);
      const period=Number(match?.id||0), college=normalize(find('.ter-import-college').value);
      const recordsArea=find('.ter-import-records');
      let reviewTools=dialog.querySelector('.ter-import-review-tools');
      if(!reviewTools){reviewTools=document.createElement('div');reviewTools.className='ter-import-review-tools';reviewTools.innerHTML='<p class="ter-import-review-count" role="status"></p><label><input type="checkbox" class="ter-import-flagged-only"> Show only records needing attention</label>';recordsArea.before(reviewTools);reviewTools.querySelector('input').addEventListener('change',event=>recordsArea.querySelectorAll('.ter-import-record').forEach(row=>{row.hidden=event.target.checked&&row.dataset.flagged!=='true';}));}
      let flagged=0;
      find('.ter-import-records').innerHTML=parsed.map((r,index)=>{
        const rowCollege=excelHasCollege?normalize(r.college):college;
        const same=context.data.records.filter(x=>Number(x.period_id)===period&&normalize(x.college)===rowCollege&&normalize(x.first_name)===normalize(r.first_name));
        const exact=same.some(x=>normalize(x.last_name)===normalize(r.last_name)&&canonicalDepartment(x.department)===canonicalDepartment(r.department));
        const warning=exact?'Existing matching record: it will be skipped.':same.length?'Possible existing faculty match: check the spelling.':'';
        const incomplete=r.scores.some(s=>s===null), nameSuggestion=savedNameSuggestion(r,rowCollege), corrected=(r.score_notes||[]).some(Boolean);
        const needsAttention=Boolean(incomplete||nameSuggestion||corrected||r.overall_mismatch||warning||!r.first_name||!r.last_name||!r.department);if(needsAttention)flagged++;
        return `<details class="ter-import-record" data-flagged="${needsAttention}" ${reviewTools.querySelector('input').checked&&!needsAttention?'hidden':''} data-index="${index}"><summary><label><input type="checkbox" class="ter-import-include" checked> <span>${esc(r.last_name||'Unknown')}, ${esc(r.first_name||'Unknown')}</span></label><span class="ter-import-record-meta">${sourceType==='excel'?`Row ${r.source_row}`:`Page ${r.page}`}${incomplete?' · Unreadable scores':''}${corrected?' · Check score readings':''}${nameSuggestion?' · Possible saved name':''}${r.overall_mismatch?' · Overall differs':''}${warning?' · Possible duplicate':''}</span></summary>${sourceType==='excel'?`<button type="button" class="ter-import-goto-row" data-source-index="${index}">View original worksheet row ${Number(r.source_row)}</button>`:`<button type="button" class="ter-import-goto-page" data-pdf-page="${Number(r.page)}">View original page ${Number(r.page)}</button>`}<div class="ter-form-grid"><label>Last name<input class="ter-import-last" value="${esc(r.last_name)}" maxlength="150"></label><label>First name<input class="ter-import-first" value="${esc(r.first_name)}" maxlength="150"></label>${excelHasCollege?`<label>College / institute<input class="ter-import-row-college" value="${esc(r.college)}" maxlength="180"></label>`:''}<label>Department / laboratory<input class="ter-import-department" value="${esc(canonicalDepartment(r.department))}" maxlength="180"></label></div>${nameSuggestion?`<p class="ter-import-warning">Possible saved name: ${esc(nameSuggestion.last_name)}, ${esc(nameSuggestion.first_name)}. Compare it with the original. <button type="button" class="ter-import-use-name" data-first="${esc(nameSuggestion.first_name)}" data-last="${esc(nameSuggestion.last_name)}">Use saved name</button></p>`:''}${warning?`<p class="ter-import-warning">${esc(warning)}</p>`:''}${r.overall_mismatch?'<p class="ter-import-warning">The mean of the extracted scores differs from the reported overall. Check each score against the original.</p>':''}<div class="ter-import-scores">${r.scores.map((v,i)=>`<label>Q${i+1}<input type="number" class="ter-import-score" min="0" max="100" step="${sourceType==='excel'?'any':'0.01'}" value="${v===null?'':esc(v)}">${r.score_notes?.[i]?`<small>${esc(r.score_notes[i])} Read: ${esc(r.raw[i]||'blank')}</small>`:''}${r.score_suggestions?.[i]!==null&&r.score_suggestions?.[i]!==undefined?`<button type="button" class="ter-import-use-score" data-score="${esc(r.score_suggestions[i])}">Use possible ${esc(r.score_suggestions[i])}</button>`:''}</label>`).join('')}</div><p class="small muted">Reported overall: ${esc(r.overall||'not recognised')} · Check the original file for names and numbers.</p></details>`;
      }).join('');
      reviewTools.querySelector('.ter-import-review-count').textContent=parsed.length+' records found · '+flagged+' flagged for attention. Review all records against the original.';
    }
    function showExcelRow(index) {
      const row=parsed[index];if(!row)return;
      excelPreview.innerHTML=`<strong>Original worksheet · ${esc(row.source_sheet)} · Row ${Number(row.source_row)}</strong><p>${esc(row.last_name)}, ${esc(row.first_name)} · ${esc(row.college||find('.ter-import-college').value)} · ${esc(row.department)}</p><div class="ter-excel-original-scores">${row.raw.map((value,i)=>`<span><b>Q${i+1}</b> ${esc(value||'—')}</span>`).join('')}</div>`;
    }
    find('.ter-import-records').addEventListener('click',event=>{
      const nameButton=event.target.closest('.ter-import-use-name'),scoreButton=event.target.closest('.ter-import-use-score'),pageButton=event.target.closest('.ter-import-goto-page'),rowButton=event.target.closest('.ter-import-goto-row');
      if(nameButton){const row=nameButton.closest('.ter-import-record');row.querySelector('.ter-import-first').value=nameButton.dataset.first;row.querySelector('.ter-import-last').value=nameButton.dataset.last;row.querySelector('summary label span').textContent=`${nameButton.dataset.last}, ${nameButton.dataset.first}`;find('.ter-import-reviewed').checked=false;}
      if(scoreButton){const input=scoreButton.parentElement.querySelector('.ter-import-score');input.value=scoreButton.dataset.score;input.dispatchEvent(new Event('input',{bubbles:true}));}
      if(pageButton){showPage(Number(pageButton.dataset.pdfPage)).then(()=>find('.ter-import-preview').scrollIntoView({block:'nearest'})).catch(e=>status.textContent='Could not render PDF page: '+e.message);}
      if(rowButton){showExcelRow(Number(rowButton.dataset.sourceIndex));excelPreview.scrollIntoView({block:'nearest'});}
    });
    function detectCollege(file,headerTexts,records) {
      const known=[...new Set(context.data.records.map(r=>r.college).filter(Boolean))];
      const compact=value=>normalize(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
      const header=compact(headerTexts.join(' '));
      const inHeader=known.filter(name=>compact(name).length>5&&header.includes(compact(name)));
      if(inHeader.length===1)return {name:inHeader[0],source:'PDF header'};
      if(inHeader.length>1)return null;
      const filename=file.name.replace(/\.pdf$/i,'').replace(/\s+(?:SY|AY|academic\s+year|school\s+year)\b.*$/i,'').trim();
      const inName=known.filter(name=>compact(filename)===compact(name));
      if(inName.length===1)return {name:inName[0],source:'file name'};
      if(/^(college\s+of|institute\s+of)\s+\S/i.test(filename))return {name:filename,source:'file name'};
      const departments=[...new Set(records.map(r=>canonicalDepartment(r.department)).filter(Boolean))];
      const matching=departments.map(dept=>[...new Set(context.data.records.filter(r=>canonicalDepartment(r.department)===dept).map(r=>r.college).filter(Boolean))]);
      if(matching.length&&matching.every(m=>m.length===1&&m[0]===matching[0][0]))return {name:matching[0][0],source:'matching departments'};
      return null;
    }
    find('.ter-import-scan').onclick=async()=>{
      const file=fileInput.files[0];
      review.hidden=true;find('.ter-import-reviewed').checked=false;error.textContent='';
      if(!file || !/\.(pdf|xlsx)$/i.test(file.name) || file.size>25*1024*1024){status.textContent='Choose a PDF or .xlsx workbook no larger than 25 MB. Older .xls files must be saved as .xlsx first.';return;}
      const scan=find('.ter-import-scan'),yearField=find('.ter-import-year'),semesterField=find('.ter-import-semester'),collegeField=find('.ter-import-college');
      const initial={year:yearField.value,semester:semesterField.value,college:collegeField.value};
      scan.disabled=true;fileInput.disabled=true;find('.ter-import-sheet').disabled=true;status.textContent='Reading file…';
      try {
        if(/\.xlsx$/i.test(file.name)) {
          sourceType='excel';caution.textContent='Check each selected name, college, department and score against the original worksheet before saving. Formula cells use their last saved values.';
          const reader=await excelReader();
          if(!workbook||workbookFile!==file){workbook=await reader.open(await file.arrayBuffer());workbookFile=file;const select=find('.ter-import-sheet');select.innerHTML=workbook.sheets.map(sheet=>`<option value="${esc(sheet.name)}">${esc(sheet.name)}</option>`).join('');const faculty=workbook.sheets.find(sheet=>/^faculty$/i.test(sheet.name.trim()));if(faculty)select.value=faculty.name;}
          sheetField.hidden=false;
          const result=await reader.parseSheet(workbook,find('.ter-import-sheet').value,file.name);
          parsed=result.records;excelHasCollege=result.hasCollegeColumn;detectedYear=result.year;detectedSemester=result.semester;
          if(!initial.year&&yearField.value===initial.year&&detectedYear){yearField.value=detectedYear;yearField.dataset.detectedValue=detectedYear;}
          if(!initial.semester&&semesterField.value===initial.semester&&detectedSemester){semesterField.value=detectedSemester;semesterField.dataset.detectedValue=detectedSemester;}
          collegeField.disabled=excelHasCollege;
          if(excelHasCollege){collegeField.value='';collegeField.placeholder='College comes from each row';}
          else {collegeField.placeholder='Select or enter a college';if(!initial.college&&collegeField.value===initial.college&&result.inferredCollege){collegeField.value=result.inferredCollege;collegeField.dataset.detectedValue=result.inferredCollege;}}
          updatePeriodNote();
          find('.ter-import-issues').innerHTML=result.issues.length?`<div class="ter-import-warning"><strong>Check the Workbook</strong><ul>${result.issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
          find('.ter-import-preview').hidden=true;excelPreview.hidden=false;redrawRecords();showExcelRow(0);review.hidden=false;
          status.textContent=`Found ${parsed.length} faculty records in ${find('.ter-import-sheet').value}. ${excelHasCollege?'Colleges come from each worksheet row.':collegeField.value?'Verify the college before saving.':'Enter the college before saving.'} Review every selected record.`;
          return;
        }
        sourceType='pdf';excelHasCollege=false;sheetField.hidden=true;collegeField.disabled=false;collegeField.placeholder='Select or enter a college';find('.ter-import-preview').hidden=false;excelPreview.hidden=true;
        caution.textContent='A scanned PDF can misread names or numbers even when they look valid. Compare every selected value with the original page.';
        if(pdf)await pdf.destroy();const lib=await pdfLibrary();pdf=await lib.getDocument({data:await file.arrayBuffer()}).promise;
        if(pdf.numPages>60)throw Error('This report has more than 60 pages. Import a college report of up to 60 pages.');
        parsed=[];pageResults=[];const headerTexts=[];
        for(let i=1;i<=pdf.numPages;i++){status.textContent=`Reading page ${i} of ${pdf.numPages}…`;const page=await pdf.getPage(i),items=(await page.getTextContent()).items,result=window.TerPdfParser.parsePage(items,i);headerTexts.push(items.slice(0,30).map(item=>item.str||'').join(' '));pageResults.push(result);parsed.push(...result.records);}
        const years=[...new Set(pageResults.map(r=>r.year).filter(Boolean))], sems=[...new Set(pageResults.map(r=>r.semester).filter(Boolean))];
        if(years.length>1||sems.length>1)throw Error('This PDF contains more than one reporting period. Import one period at a time.');
        detectedYear=years[0]||'';detectedSemester=sems[0]||'';
        if(!initial.year&&yearField.value===initial.year&&detectedYear){yearField.value=detectedYear;yearField.dataset.detectedValue=detectedYear;}
        if(!initial.semester&&semesterField.value===initial.semester&&detectedSemester){semesterField.value=detectedSemester;semesterField.dataset.detectedValue=detectedSemester;}
        const college=detectCollege(file,headerTexts,parsed);
        if(!initial.college&&collegeField.value===initial.college&&college){collegeField.value=college.name;collegeField.dataset.detectedValue=college.name;}
        updatePeriodNote();
        const problems=pageResults.flatMap(r=>r.issues);if(!years.length||!sems.length)problems.unshift('The reporting period could not be read from every page. Verify it before saving.');
        if(pageResults.some(r=>!r.year||!r.semester))problems.unshift('Some page headers could not be read. Check their reporting period.');
        find('.ter-import-issues').innerHTML=problems.length?`<div class="ter-import-warning"><strong>Pages Needing Attention</strong><ul>${problems.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:'';
        if(!parsed.length)throw Error('No faculty rows were recognised. The PDF may have no searchable text or use a different table layout.');
        const collegeNotice=college?(normalize(collegeField.value)===normalize(college.name)?`College suggested from ${college.source}; verify it.`:`The ${college.source} suggests ${college.name}; check the entered college.`):'College could not be identified; verify or enter it before saving.';
        redrawRecords();review.hidden=false;status.textContent=`Found ${parsed.length} faculty rows on ${pdf.numPages} pages. ${collegeNotice} Review every selected record.`;await showPage(1);
      } catch(e) {status.textContent='Could not read the report: '+e.message;} finally {scan.disabled=false;fileInput.disabled=false;find('.ter-import-sheet').disabled=false;}
    };
    find('.ter-import-select-all').onclick=()=>{dialog.querySelectorAll('.ter-import-include').forEach(c=>c.checked=true);find('.ter-import-reviewed').checked=false;};
    find('.ter-import-select-none').onclick=()=>{dialog.querySelectorAll('.ter-import-include').forEach(c=>c.checked=false);find('.ter-import-reviewed').checked=false;};
    find('.ter-import-save').onclick=async()=>{
      error.textContent='';const college=find('.ter-import-college').value.trim(), year=find('.ter-import-year').value.trim(), semester=find('.ter-import-semester').value;
      if(!find('.ter-import-reviewed').checked){error.textContent='Confirm that you have checked the selected records against the original file.';return;}
      if((!college&&!excelHasCollege)||!/^\d{4}-\d{4}$/.test(year)||Number(year.slice(5))!==Number(year.slice(0,4))+1||!semester){error.textContent='Enter the college if needed, a valid academic year such as 2025-2026, and the semester.';return;}
      if(context.data.periods.filter(p=>p.school_year===year&&semesterKey(p.semester)===semester).length>1){error.textContent='More than one matching reporting period exists. Resolve the duplicate periods before importing.';return;}
      const records=[];
      for(const row of dialog.querySelectorAll('.ter-import-record')){
        if(!row.querySelector('.ter-import-include').checked)continue;
        const first_name=row.querySelector('.ter-import-first').value.trim(),last_name=row.querySelector('.ter-import-last').value.trim(),department=row.querySelector('.ter-import-department').value.trim(),rowCollege=excelHasCollege?row.querySelector('.ter-import-row-college').value.trim():college;
        const inputs=[...row.querySelectorAll('.ter-import-score')];
        if(!first_name||!last_name||!rowCollege||!department||inputs.some(i=>i.value.trim()===''||!i.validity.valid)){row.open=true;error.textContent='Complete the names, college, department, and all scores from 0 to 100 for each selected record.';row.scrollIntoView({block:'center'});return;}
        records.push({first_name,last_name,college:rowCollege,department,scores:inputs.map(i=>Number(i.value))});
      }
      if(!records.length){error.textContent='Select at least one record.';return;}
      if(records.length>500){error.textContent='Select at most 500 records per import.';return;}
      const save=find('.ter-import-save');save.disabled=true;status.textContent='Saving reviewed records…';
      let result;
      try { result=await context.request('import-records',{period:{school_year:year,semester:semester==='first'?'First Semester':'Second Semester'},records}); }
      catch(e){error.textContent=e.message;status.textContent=e.outcomeUnknown?'The server did not confirm whether the records were saved. Your review is still open.':'Import was not completed.';if(e.code==='hosting_challenge'){const link=document.createElement('a');link.href=new URL('index.html',document.baseURI).href;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open OME in a new tab';error.append(' ',link);}save.disabled=false;return;}
      try {await context.onSaved(result.period_id,`Imported ${result.saved} records; ${result.skipped} matching records were skipped.${result.period_created?' Reporting period created.':''}`);if(dialog.isConnected)dialog.close();}
      catch(e){status.textContent=`${result.saved} records were saved; ${result.skipped} were skipped. Refresh the page to see them.`;error.textContent='The dashboard could not be refreshed: '+e.message;}
      finally{save.disabled=false;}
    };
  }
  window.TerPdfImport={mount};
})();
