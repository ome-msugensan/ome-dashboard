/* Department/Division Performance Commitment and Review workspace. */
(function () {
  'use strict';
  const O=window.OME, esc=O.esc;
  let records=[],canEdit=false,rootEl=null,draft=null,currentId=0,busy=false,dirty=false;
  const filters={office:'',period:'',search:''};
  const periodKey=r=>JSON.stringify([r.period_start||'',r.period_end||'']);
  const periodLabel=r=>[r.period_start,r.period_end].filter(Boolean).join(' â€“ ');
  const fields=[
    ['office','Office / Division','text',true],['ratee','Name in Commitment Statement','text'],
    ['ratee_signature','Ratee Name and Credentials','text'],['supervisor','Immediate Supervisor','text'],
    ['period_start','Reporting Period Start','text',true],['period_end','Reporting Period End','text',true],
    ['date','Ratee Date','text'],['reviewed_date','Reviewed Date','text'],['approved_date','Approved Date','text'],
    ['discussed_date','Discussed Date','text'],['assessed_date','Assessed Date','text'],['final_date','Final Rating Date','text']
  ];
  function empty() {return Object.fromEntries([...fields.map(([key])=>[key,'']),['comments',''],['average_rating',''],['final_average_rating',''],['rows',[{}]]]);}
  function head(title,description) {return '<div class="section-head kpi-page-head"><div><span class="kpi-head-eyebrow">Office of Monitoring and Evaluation Â· University KPI Monitoring</span><h2>'+title+'</h2><p class="muted">'+description+'</p></div></div>';}
  async function request(action,body) {
    const response=await fetch('dpcr_api.php?action='+action,{method:body?'POST':'GET',credentials:'same-origin',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});
    let value;try{value=await response.json()}catch(_){throw Error(body?'The server did not confirm the save. Check the records before retrying.':'Could not load DPCR records.')}
    if(!response.ok)throw Error(value.error||'The request failed.');return value;
  }
  function loadWord() {
    if(window.OME_DPCR_WORD)return Promise.resolve();
    return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='js/dpcr-word.js?v=20261215';s.onload=resolve;s.onerror=()=>reject(Error('The Word file tools could not be loaded.'));document.head.append(s);});
  }
  function status(message,isError=false) {
    const box=rootEl.querySelector('#dpcr-status');
    if(!box)return;box.hidden=!message;box.textContent=message;box.classList.toggle('is-error',isError);
    box.setAttribute('role',isError?'alert':'status');
    const footer=rootEl.querySelector('#dpcr-footer-status');
    if(footer){footer.hidden=!message;footer.textContent=message;footer.classList.toggle('is-error',isError);}
  }
  async function refresh(){const data=await request('list');records=data.records;canEdit=data.canEdit;}
  function list() {
    dirty=false;draft=null;currentId=0;
    rootEl.innerHTML=head('DPCR Records','Division / Department Performance Commitment and Review')+
      '<section class="card dpcr-list"><div class="dpcr-toolbar dpcr-list-heading"><div><h3>Office Records</h3><p class="muted">View, manage, and download office performance commitments.</p></div>'+
      (canEdit?'<div class="dpcr-actions"><a class="btn subtle" href="#/dpcr-trash">Recently Deleted</a><button type="button" class="btn subtle" id="dpcr-import">Import Word File</button><button type="button" class="btn" id="dpcr-add">Add DPCR</button><input type="file" id="dpcr-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></div>':'')+
      '</div><p id="dpcr-status" class="dpcr-status" hidden></p><div class="dpcr-list-filter"><label class="dpcr-search">Office / Division<select id="dpcr-office-filter"><option value="">All offices</option></select></label><label class="dpcr-search">Reporting Period<select id="dpcr-period-filter"><option value="">All reporting periods</option></select></label><label class="dpcr-search">Search records<input type="search" id="dpcr-search" placeholder="Search by office, period, or ratee"></label><button type="button" class="btn subtle" id="dpcr-clear-filters">Clear Filters</button></div><div class="dpcr-results-heading"><h4>Records</h4><span id="dpcr-results-count" aria-live="polite"></span></div><div id="dpcr-records"></div></section>';
    const officeSelect=rootEl.querySelector('#dpcr-office-filter'),periodSelect=rootEl.querySelector('#dpcr-period-filter'),search=rootEl.querySelector('#dpcr-search');
    const offices=[...new Set(records.map(r=>r.office).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    if(filters.office&&!offices.includes(filters.office))offices.push(filters.office);
    offices.forEach(value=>officeSelect.add(new Option(value,value)));
    const periods=new Map(records.map(r=>[periodKey(r),periodLabel(r)]).filter(([,label])=>label));
    if(filters.period&&!periods.has(filters.period)){try{periods.set(filters.period,JSON.parse(filters.period).join(' â€“ '));}catch(_){filters.period='';}}
    [...periods.entries()].sort((a,b)=>a[1].localeCompare(b[1])).forEach(([value,label])=>periodSelect.add(new Option(label,value)));
    officeSelect.value=filters.office;periodSelect.value=filters.period;search.value=filters.search;
    const draw=()=>{filters.office=officeSelect.value;filters.period=periodSelect.value;filters.search=search.value;const query=filters.search.trim().toLocaleLowerCase();
      const matches=records.filter(r=>(!filters.office||r.office===filters.office)&&(!filters.period||periodKey(r)===filters.period)&&[r.office,r.period_start,r.period_end,r.ratee].some(x=>String(x||'').toLocaleLowerCase().includes(query)));
      rootEl.querySelector('#dpcr-results-count').textContent=matches.length+' of '+records.length+' '+(records.length===1?'record':'records');
      rootEl.querySelector('#dpcr-records').innerHTML=matches.length?'<div class="dpcr-table-wrap"><table class="dpcr-table"><colgroup><col class="dpcr-col-office"><col class="dpcr-col-period"><col class="dpcr-col-ratee"><col class="dpcr-col-action"></colgroup><thead><tr><th scope="col">Office / Division</th><th scope="col">Reporting Period</th><th scope="col">Ratee</th><th scope="col">Action</th></tr></thead><tbody>'+
        matches.map(r=>'<tr><th scope="row">'+esc(r.office)+'</th><td data-label="Reporting Period"><span>'+esc(r.period_start)+' â€“ '+esc(r.period_end)+'</span></td><td data-label="Ratee"><span>'+esc(r.ratee||'â€”')+'</span></td><td class="dpcr-action-cell"><div class="dpcr-record-actions"><button type="button" class="btn subtle dpcr-open" data-id="'+Number(r.id)+'" aria-label="'+(canEdit?'Open and edit ':'View ')+esc(r.office)+', '+esc(r.period_start)+' to '+esc(r.period_end)+'">'+(canEdit?'Open Record':'View Record')+'</button>'+(canEdit?'<button type="button" class="btn subtle dpcr-delete" data-id="'+Number(r.id)+'" aria-label="Delete '+esc(r.office)+', '+esc(r.period_start)+' to '+esc(r.period_end)+'">Delete</button>':'')+'</div></td></tr>').join('')+'</tbody></table></div>':'<div class="dpcr-empty"><strong>'+(records.length?'No records found':'No DPCR records yet')+'</strong><p>'+(records.length?'Try different filters or clear your search.':(canEdit?'Add a record or import a Word file to get started.':'Records will appear here when they are available.'))+'</p></div>';
      rootEl.querySelectorAll('.dpcr-open').forEach(button=>button.onclick=async()=>{button.disabled=true;try{const result=await request('get&id='+encodeURIComponent(button.dataset.id));currentId=Number(result.id);draft=result.record;editor(false);}catch(e){status(e.message,true);button.disabled=false;}});
      rootEl.querySelectorAll('.dpcr-delete').forEach(button=>button.onclick=async()=>{const id=Number(button.dataset.id),record=records.find(r=>Number(r.id)===id);if(!record||!confirm('Move the DPCR for '+record.office+' ('+periodLabel(record)+') to Recently Deleted?'))return;button.disabled=true;try{await request('delete',{id});records=records.filter(r=>Number(r.id)!==id);draw();status('DPCR record moved to Recently Deleted.');search.focus();}catch(e){status(e.message,true);button.disabled=false;}});
    };
    search.oninput=draw;officeSelect.onchange=draw;periodSelect.onchange=draw;
    rootEl.querySelector('#dpcr-clear-filters').onclick=()=>{officeSelect.value='';periodSelect.value='';search.value='';draw();};draw();
    if(!canEdit)return;
    rootEl.querySelector('#dpcr-add').onclick=()=>{draft=empty();editor(false);};
    const file=rootEl.querySelector('#dpcr-file');
    rootEl.querySelector('#dpcr-import').onclick=()=>file.click();
    file.onchange=async()=>{const selected=file.files[0];if(!selected)return;try{status('Reading Word documentâ€¦');await loadWord();draft=Object.assign(empty(),await OME_DPCR_WORD.read(selected));currentId=0;editor(true);}catch(e){status(e.message,true);}finally{file.value='';}};
  }
  function editor(imported) {
    const readOnly=!canEdit;
    const fieldByName=Object.fromEntries(fields.map(field=>[field[0],field]));
    const input=(key, hint='')=>{const [name,label,type,required]=fieldByName[key];return '<label class="dpcr-field"><span>'+esc(label)+(required?' <span class="dpcr-required" aria-hidden="true">*</span>':'')+'</span>'+
      (hint?'<small id="dpcr-hint-'+name+'">'+esc(hint)+'</small>':'')+
      '<input type="'+type+'" name="'+name+'" maxlength="255" value="'+esc(draft[name]||'')+'" '+(hint?'aria-describedby="dpcr-hint-'+name+'" ':'')+(required?'required ':'')+(readOnly?'readonly':'')+'></label>';};
    const sectionHead=(number,title,description)=>'<div class="dpcr-section-heading"><span class="dpcr-section-number" aria-hidden="true">'+number+'</span><div><h3 tabindex="-1">'+title+'</h3><p>'+description+'</p></div></div>';
    if(imported)dirty=true;
    rootEl.innerHTML=head(currentId?'DPCR Record':'New DPCR',readOnly?'Review the record or download a copy of the DPCR.':'Complete the details below, then save or download the DPCR.')+
      '<form id="dpcr-form"><div class="dpcr-editor-bar"><button type="button" class="btn subtle dpcr-back-button" id="dpcr-back">&larr; Back to Records</button><div class="dpcr-actions">'+
      '<span class="dpcr-save-state" aria-live="polite">'+(dirty?'Unsaved changes':currentId?'Saved record':'New record')+'</span><button type="button" class="btn subtle" id="dpcr-export">Download Word</button>'+(canEdit?'<button type="submit" class="btn" id="dpcr-save">Save Record</button>':'')+'</div></div>'+
      (imported?'<p class="dpcr-import-note" role="status"><strong>Imported as a draft.</strong> Review the information and performance entries against the original document before saving.</p>':'')+
      '<p id="dpcr-status" class="dpcr-status" hidden></p><div class="dpcr-workspace"><nav class="dpcr-section-nav" aria-label="DPCR form sections"><span>IN THIS RECORD</span><button type="button" data-goto="dpcr-office">01 <b>Office Details</b></button><button type="button" data-goto="dpcr-performance">02 <b>Performance Entries</b></button><button type="button" data-goto="dpcr-review">03 <b>Ratings and Review</b></button><p>Fields marked <span class="dpcr-required">*</span> are required.</p></nav><div class="dpcr-content">'+
      '<section class="card dpcr-section" id="dpcr-office">'+sectionHead('01','Office Details','Identify the office, reporting period and people named in the commitment.')+
      '<div class="dpcr-subsection"><h4>Office and Reporting Period</h4><div class="dpcr-grid dpcr-grid-two">'+input('office')+input('ratee','As written in the commitment statement.')+input('period_start','For example, January 1, 2026.')+input('period_end','For example, June 30, 2026.')+'</div></div>'+
      '<div class="dpcr-subsection"><h4>Names for Review</h4><p class="dpcr-help">These names appear in the signature areas of the Word template.</p><div class="dpcr-grid dpcr-grid-two">'+input('ratee_signature','Include credentials if needed.')+input('supervisor')+'</div></div>'+
      '<div class="dpcr-subsection"><h4>Signature Dates <span class="dpcr-optional">Optional</span></h4><p class="dpcr-help">Enter the dates as recorded on the signed document.</p><div class="dpcr-grid">'+['date','reviewed_date','approved_date','discussed_date','assessed_date','final_date'].map(name=>input(name)).join('')+'</div></div></section>'+
      '<section class="card dpcr-section" id="dpcr-performance">'+sectionHead('02','Performance Entries','Add one entry for each success indicator in the DPCR.')+
      '<div class="dpcr-entry-toolbar"><p id="dpcr-count" aria-live="polite"></p>'+(canEdit?'<button type="button" class="btn subtle" id="dpcr-add-row">+ Add Performance Entry</button>':'')+'</div><div id="dpcr-rows"></div></section>'+
      '<section class="card dpcr-section" id="dpcr-review">'+sectionHead('03','Ratings and Review','Record the overall ratings and comments from the DPCR.')+
      '<div class="dpcr-grid dpcr-grid-two"><label class="dpcr-field"><span>Average Rating</span><input name="average_rating" value="'+esc(draft.average_rating||'')+'" '+(readOnly?'readonly':'')+'></label>'+
      '<label class="dpcr-field"><span>Final Average Rating</span><input name="final_average_rating" value="'+esc(draft.final_average_rating||'')+'" '+(readOnly?'readonly':'')+'></label><label class="dpcr-field dpcr-wide"><span>Comments and Recommendations</span><textarea name="comments" rows="4" '+(readOnly?'readonly':'')+'>'+esc(draft.comments||'')+'</textarea></label></div></section>'+
      '<p id="dpcr-footer-status" class="dpcr-status" hidden></p><div class="dpcr-bottom-actions"><p>Review the details before saving or downloading.</p><div class="dpcr-actions"><button type="button" class="btn subtle" id="dpcr-export-bottom">Download Word</button>'+(canEdit?'<button type="submit" class="btn">Save Record</button>':'')+'</div></div></div></div></form>';
    const form=rootEl.querySelector('#dpcr-form'), rows=rootEl.querySelector('#dpcr-rows');
    const markDirty=()=>{if(!canEdit)return;dirty=true;rootEl.querySelector('.dpcr-save-state').textContent='Unsaved changes';};
    function drawRows(openIndex=-1) {
      const open=new Set([...rows.querySelectorAll('details[open]')].map(el=>Number(el.dataset.index)));
      if(openIndex>=0)open.add(openIndex);
      const rowField=(row,index,key,label,multiline=false)=>'<label class="dpcr-field'+(multiline?' dpcr-wide':'')+'"><span>'+label+'</span>'+
        (multiline?'<textarea data-row="'+index+'" data-field="'+key+'" maxlength="5000" rows="3" '+(readOnly?'readonly':'')+'>'+esc(row[key]||'')+'</textarea>':'<input data-row="'+index+'" data-field="'+key+'" maxlength="5000" value="'+esc(row[key]||'')+'" '+(readOnly?'readonly':'')+'>')+'</label>';
      rows.innerHTML=draft.rows.map((row,index)=>'<details class="dpcr-entry" data-index="'+index+'" '+(open.has(index)?'open':'')+'><summary><span class="dpcr-entry-number">'+(index+1)+'</span><span class="dpcr-entry-summary"><strong>Performance Entry '+(index+1)+'</strong><span class="dpcr-entry-title">'+esc(row.output||row.indicator||'Untitled entry')+'</span></span><span class="dpcr-entry-chevron" aria-hidden="true"></span></summary>'+
        '<fieldset class="dpcr-row"><legend class="dpcr-visually-hidden">Performance Entry '+(index+1)+'</legend><div class="dpcr-grid dpcr-grid-two">'+
        rowField(row,index,'output','Major Final Output',true)+rowField(row,index,'indicator','Success Indicator (Target + Measure)',true)+rowField(row,index,'budget','Allotted Budget')+rowField(row,index,'accountable','Division / Person Accountable')+rowField(row,index,'actual','Actual Accomplishments',true)+'</div>'+
        '<fieldset class="dpcr-ratings"><legend>Performance Ratings</legend><p class="dpcr-help">Enter the ratings as recorded. The average is not calculated automatically.</p><div class="dpcr-rating-grid">'+
        rowField(row,index,'q','Quality (Q)')+rowField(row,index,'e','Efficiency (E)')+rowField(row,index,'t','Timeliness (T)')+rowField(row,index,'a','Average (A)')+'</div></fieldset>'+
        '<div class="dpcr-grid">'+rowField(row,index,'remarks','Remarks',true)+'</div>'+(canEdit?'<div class="dpcr-remove-wrap"><button type="button" class="btn subtle dpcr-remove" data-index="'+index+'">Remove Entry</button></div>':'')+'</fieldset></details>').join('') || '<p class="dpcr-no-entries">No performance entries yet.</p>';
      rootEl.querySelector('#dpcr-count').textContent=draft.rows.length+' '+(draft.rows.length===1?'entry':'entries');
      const add=rootEl.querySelector('#dpcr-add-row');if(add)add.disabled=draft.rows.length>=150;
      rows.querySelectorAll('.dpcr-remove').forEach(button=>button.onclick=()=>{const index=Number(button.dataset.index);if(Object.values(draft.rows[index]).some(value=>String(value||'').trim())&&!confirm('Remove this performance entry?'))return;draft.rows.splice(index,1);markDirty();rows.innerHTML='';drawRows();rootEl.querySelector('#dpcr-add-row')?.focus();});
    }
    if(!Array.isArray(draft.rows))draft.rows=[];
    drawRows(!currentId&&!imported&&draft.rows.length===1?0:-1);
    if(canEdit)rootEl.querySelector('#dpcr-add-row').onclick=()=>{if(draft.rows.length>=150)return;draft.rows.push({});markDirty();drawRows(draft.rows.length-1);rows.lastElementChild?.querySelector('textarea')?.focus();};
    form.addEventListener('input',event=>{const target=event.target;
      if(target.dataset.row!==undefined){const row=draft.rows[Number(target.dataset.row)];row[target.dataset.field]=target.value;const title=target.closest('details')?.querySelector('.dpcr-entry-title');if(title)title.textContent=row.output||row.indicator||'Untitled entry';}
      else if(target.name)draft[target.name]=target.value;
      markDirty();
    });
    rootEl.querySelectorAll('[data-goto]').forEach(button=>button.onclick=()=>{const section=rootEl.querySelector('#'+button.dataset.goto);section.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});section.querySelector('h3').focus({preventScroll:true});});
    rootEl.querySelector('#dpcr-back').onclick=async()=>{if(dirty&&!confirm('Discard unsaved changes?'))return;try{await refresh();list();}catch(e){status(e.message,true)}};
    const exportWord=async event=>{const button=event.currentTarget;button.disabled=true;try{await loadWord();await OME_DPCR_WORD.download(draft);status('Word document downloaded.');}catch(e){status(e.message,true)}finally{button.disabled=false;}};
    rootEl.querySelector('#dpcr-export').onclick=exportWord;rootEl.querySelector('#dpcr-export-bottom').onclick=exportWord;
    form.onsubmit=async event=>{event.preventDefault();if(!canEdit||busy)return;busy=true;const buttons=form.querySelectorAll('[type="submit"]');buttons.forEach(button=>{button.disabled=true;});
      try{const saved=await request('save',{id:currentId,record:draft});currentId=Number(saved.id);dirty=false;rootEl.querySelector('.dpcr-save-state').textContent='Saved';status('DPCR record saved.');}
      catch(e){status(e.message,true)}finally{busy=false;buttons.forEach(button=>{button.disabled=false;});}
    };
  }
  O.views['dpcr-trash']=async root=>{
    rootEl=root;
    root.innerHTML=head('Recently Deleted','Restore DPCR records that were removed from the active list.')+
      '<section class="card dpcr-list"><div class="dpcr-toolbar dpcr-list-heading"><div><h3>Deleted DPCR Records</h3><p class="muted">Restore a record to return it to the active list.</p></div><a class="btn subtle" href="#/dpcr">&larr; Back to DPCR Records</a></div><p id="dpcr-trash-status" role="status" aria-live="polite">Loading deleted records…</p><div id="dpcr-trash-records"></div></section>';
    const statusBox=root.querySelector('#dpcr-trash-status'),container=root.querySelector('#dpcr-trash-records');
    async function load(){
      try{const data=await request('trash');if(location.hash.split('?')[0]!=='#/dpcr-trash')return;
        statusBox.textContent=data.records.length+' '+(data.records.length===1?'record':'records')+' in Recently Deleted';
        container.innerHTML=data.records.length?'<div class="dpcr-table-wrap"><table class="dpcr-table dpcr-trash-table"><thead><tr><th scope="col">Office / Division</th><th scope="col">Reporting Period</th><th scope="col">Deleted</th><th scope="col">Action</th></tr></thead><tbody>'+data.records.map(r=>'<tr><th scope="row">'+esc(r.office)+'</th><td data-label="Reporting Period"><span>'+esc(periodLabel(r))+'</span></td><td data-label="Deleted"><span>'+esc(r.deleted_at)+'</span></td><td class="dpcr-action-cell"><button type="button" class="btn subtle dpcr-restore" data-id="'+Number(r.id)+'" aria-label="Restore '+esc(r.office)+', '+esc(periodLabel(r))+'">Restore</button></td></tr>').join('')+'</tbody></table></div>':'<p class="dpcr-empty">No deleted DPCR records.</p>';
        container.querySelectorAll('.dpcr-restore').forEach(button=>button.onclick=async()=>{button.disabled=true;try{await request('restore',{id:Number(button.dataset.id)});await load();statusBox.textContent='DPCR record restored. '+statusBox.textContent;}catch(e){statusBox.textContent=e.message;button.disabled=false;}});
      }catch(e){statusBox.textContent=e.message;}
    }
    await load();
  };
  O.views.dpcr=async root=>{rootEl=root;root.innerHTML='<div class="card" role="status">Loading DPCR recordsâ€¦</div>';
    try{await refresh();if(root===document.getElementById('view')&&location.hash.split('?')[0]==='#/dpcr')list();}
    catch(e){root.innerHTML=head('DPCR Records','')+'<div class="card" role="alert">'+esc(e.message)+'</div>';}};
})();
