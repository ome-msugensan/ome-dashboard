(function infrastructure(){
  'use strict';
  const {views,esc} = window.OME;
  const money = new Intl.NumberFormat('en-PH', {style:'currency',currency:'PHP'});
  const moneyFields = {project_cost:'Total Project Cost',appropriations:'Appropriations',allotment:'Allotment',obligations:'Obligations',disbursements:'Disbursements'};
  const scheduleFields = {start_dates:'Start Dates',end_dates:'End Dates',fund_source:'Fund Source',funding_agency:'Funding Agency'};
  const indicatorFields = {name:'Output Indicator',end_target:'End-of-Project Target',target:'Target to Date',actual:'Actual to Date'};
  const progressTerms = {
    target: {label:'Target', help:'The percentage of physical work scheduled to be completed by the end of the reporting quarter.'},
    actual: {label:'Actual', help:'The percentage of physical work completed as of the reporting quarter.'},
    slippage: {label:'Slippage', help:'Actual minus target, measured in percentage points (pp). For example, 98% actual against a 100% target is −2 pp. Negative is behind, zero is on target, and positive is ahead.'}
  };
  const base = '#/infrastructure';
  let selected = '';
  const quarterLabel = value => value ? `Quarter ${value.slice(-1)}, ${value.slice(0, 4)}` : 'No reporting quarter';
  const present = value => value !== null && value !== undefined && value !== '';
  const val = value => present(value) ? esc(String(value)) : 'Not Reported';
  const amount = value => present(value) ? money.format(value) : 'Not Reported';
  const percent = value => present(value) ? `${Number(value)}%` : 'Not Reported';
  function gap(record) {
    if (!present(record.target) || !present(record.actual)) return null;
    return Math.round((Number(record.actual)-Number(record.target))*100)/100;
  }
  function matchesProgress(record,filter) {
    if(!filter)return true;
    if(filter==='complete')return present(record.actual)&&Number(record.actual)>=100;
    const n=gap(record);
    return filter==='unreported'?n===null:filter==='below'?n!==null&&n<0:filter==='above'?n!==null&&n>0:n!==null&&n===0;
  }
  function difference(record, explainUnit = false) {
    const n=gap(record);
    const unit=explainUnit ? '<abbr title="Percentage points">pp</abbr>' : 'pp';
    return n===null ? 'Not Reported' : `${n>0?'+':''}${n} ${unit}`;
  }
  function metricHelp(key) {
    const {label,help}=progressTerms[key];
    return `<span class="infra-help">
      <button type="button" aria-describedby="infra-help-${key}">${label}<span aria-hidden="true">?</span></button>
      <span class="infra-tooltip" id="infra-help-${key}" role="tooltip">${help}</span></span>`;
  }
  function projectRecord(r,manage) {
    return `<div class="infra-entry" data-project-id="${Number(r.id)}"><details><summary>
      <span class="infra-entry-name">${esc(r.title)}${present(r.code)?`<small>${val(r.code)}</small>`:''}</span>
      <span class="infra-status${String(r.status).trim().toLowerCase()==='endorsed'?' is-endorsed':''}">${present(r.status)?val(r.status):'Status not reported'}</span>
      ${[[progressTerms.target.label,percent(r.target)],[progressTerms.actual.label,percent(r.actual)],[progressTerms.slippage.label,difference(r,true)]].map(([label,value])=>
        `<span class="infra-entry-metric"><span>${label}</span><strong>${value}</strong></span>`).join('')}
      </summary>${projectDetail(r)}</details>
      ${manage?`<div class="infra-actions"><button class="btn ghost" data-edit="${Number(r.id)}">Edit</button><button class="btn ghost" data-images="${Number(r.id)}">Manage Images</button><button class="btn danger" data-delete="${Number(r.id)}">Delete</button></div>`:''}</div>`;
  }
  async function request(action, data) {
    const res=await fetch('infrastructure_api.php'+(action?'?action='+action:''), data ?
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)} : {cache:'no-store'});
    const result=await res.json().catch(()=>({error:'The server returned an unreadable response.'}));
    if(!res.ok) throw new Error(result.error || 'The report could not be loaded.');
    return result;
  }
  function detailList(entries) {
    return `<dl class="infra-details">${entries.map(([label,value,numeric])=>`<div${numeric?' class="infra-numeric"':''}><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  }
  function indicatorTable(indicators) {
    if (!indicators.length) return '<p class="muted">No output indicators reported.</p>';
    const fields=Object.entries(indicatorFields);
    return `<div class="infra-indicator-scroll"><table class="infra-indicator-table" aria-label="Output Indicators"><thead><tr>
      ${fields.map(([,label])=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>
      ${indicators.map(item=>`<tr><th scope="row">${val(item.name)}</th>${fields.slice(1).map(([key])=>`<td>${val(item[key])}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>`;
  }
  function projectDetail(r) {
    return `<div class="infra-report">
      <section class="infra-detail-section infra-progress"><h4>Overall Weighted Physical Accomplishment (OWPA)</h4>${detailList([['Target',percent(r.target)],['Actual',percent(r.actual)],['Slippage',difference(r,true)]])}</section>
      <section class="infra-detail-section infra-financial"><h4>Financial Status</h4>${detailList(Object.entries(moneyFields).map(([k,l])=>[l,amount(r[k])]))}</section>
      <section class="infra-detail-section infra-schedule"><h4>Schedule and Funding</h4>${detailList([['Project Code',val(r.code)],...Object.entries(scheduleFields).map(([k,l])=>[l,val(r[k])])])}</section>
      <section class="infra-detail-section"><h4>Output Indicators</h4>${indicatorTable(r.indicators)}</section>
      <section class="infra-detail-section infra-employment"><h4>Employment and Endorsement</h4>${detailList([['Male',val(r.jobs_m),true],['Female',val(r.jobs_f),true],['Endorsement Status',val(r.status)]])}</section>
      <section class="infra-detail-section infra-remarks"><h4>Remarks</h4>${detailList([['Project Remarks',val(r.remarks)],['Regional Office Remarks',val(r.nro_remarks)]])}</section></div>`;
  }
  function overview(rows) {
    function metric(label,value,note) {
      return `<div class="lic-summary-card"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
    }
    function financial(key) {
      const reported=rows.filter(r=>present(r[key]));
      const cents=reported.reduce((sum,r)=>sum+Math.round(Number(r[key])*100),0);
      return metric(moneyFields[key],reported.length?amount(cents/100):'—',`${reported.length} of ${rows.length} projects reporting`);
    }
    const comparable=rows.filter(r=>gap(r)!==null);
    return `<section class="infra-metrics" aria-label="Quarter summary">${metric('Projects Reported',rows.length,quarterLabel(selected))}
      ${financial('obligations')}${financial('disbursements')}${metric('Below Target',comparable.length?comparable.filter(r=>gap(r)<0).length:'—',comparable.length?`${comparable.length} projects with comparable progress`:'No comparable data')}</section>
      <details class="card infra-panel infra-comparison"><summary>Compare Physical Progress</summary><p class="muted">Overall weighted physical accomplishment (OWPA) to date. Slippage is actual minus target, in percentage points.</p>
      <div class="infra-legend"><i></i> Actual Progress <b></b> Target</div>
      ${rows.map(r=>`<div class="infra-chart-row"><span>${esc(r.title)}</span><div class="infra-track" aria-hidden="true">${present(r.actual)?`<i style="width:${Number(r.actual)}%"></i>`:''}${present(r.target)?`<b style="left:${Number(r.target)}%"></b>`:''}</div>
        <div class="infra-chart-label"><strong>${percent(r.actual)} actual</strong> · ${percent(r.target)} target <small>${difference(r,true)} slippage</small></div></div>`).join('')}</details>`;
  }
  function field(name,label,value='',type='text',attrs='') {
    const v=esc(String(value??''));
    return `<label>${label}${type==='textarea'?`<textarea name="${name}" ${attrs}>${v}</textarea>`:`<input name="${name}" type="${type}" value="${v}" ${attrs}>`}</label>`;
  }
  function indicatorRow(item={}) {
    return `<div class="infra-indicator">${Object.entries(indicatorFields).map(([k,l])=>field('ind_'+k,l,item[k],'text',k==='name'?'required maxlength="300"':'maxlength="100"')).join('')}<button type="button" class="btn ghost" data-remove>Remove indicator</button></div>`;
  }
  function editor(host,record,done) {
    const r=record||{period:selected||`${new Date().getFullYear()}-Q1`};
    const [year,quarter]=r.period.split('-');
    const dialog=document.createElement('dialog');
    dialog.className='infra-dialog';
    dialog.setAttribute('aria-labelledby','infra-dialog-title');
    dialog.innerHTML=`<form data-editor-form><header><h2 id="infra-dialog-title">${record?'Edit':'Add'} Quarterly Project</h2><button class="btn ghost" type="button" data-close aria-label="Close editor">×</button></header>
      <div class="infra-fields">
        <fieldset><legend>Project and Reporting Period</legend><div class="infra-grid">
          ${field('title','Project Title',r.title,'textarea','required maxlength="180" class="infra-title"')}
          ${field('code','Project Code',r.code,'text','maxlength="100"')}
          ${field('year','Reporting Year',year,'number','required min="1000" max="9999"')}<label>Quarter<select name="quarter" aria-label="Quarter">${['Q1','Q2','Q3','Q4'].map(q=>`<option ${q===quarter?'selected':''}>${q}</option>`).join('')}</select></label></div></fieldset>
        <fieldset><legend>Implementation Schedule and Funding</legend><div class="infra-grid">${Object.entries(scheduleFields).map(([k,l])=>field(k,l,r[k],'textarea','maxlength="500"')).join('')}</div></fieldset>
        <fieldset><legend>Financial Status (PHP)</legend><div class="infra-grid">${Object.entries(moneyFields).map(([k,l])=>field(k,l,r[k],'number','min="0" max="9999999999999.99" step=".01"')).join('')}</div></fieldset>
        <fieldset><legend>Overall Weighted Physical Accomplishment (OWPA)</legend><div class="infra-grid">${field('target','Target Progress (%)',r.target,'number','min="0" max="100" step=".01"')}${field('actual','Actual Progress (%)',r.actual,'number','min="0" max="100" step=".01"')}</div><p>Slippage (actual minus target) <output></output></p><p class="muted small">Slippage is measured in percentage points (pp).</p></fieldset>
        <fieldset><legend>Output Indicators</legend><div data-indicators>${(r.indicators||[]).map(indicatorRow).join('')}</div><button type="button" class="btn ghost" data-add>Add indicator</button></fieldset>
        <fieldset><legend>Employment Generated</legend><div class="infra-grid">${field('jobs_m','Male',r.jobs_m,'number','min="0" max="999999999"')}${field('jobs_f','Female',r.jobs_f,'number','min="0" max="999999999"')}</div></fieldset>
        <fieldset><legend>Status and Remarks</legend><div class="infra-grid">${field('status','Endorsement Status',r.status,'text','maxlength="100"')}${field('remarks','Project Remarks',r.remarks,'textarea','maxlength="4000"')}${field('nro_remarks','Regional Office Remarks',r.nro_remarks,'textarea','maxlength="4000"')}</div></fieldset>
      </div><footer><p role="alert" tabindex="-1"></p><button class="btn ghost" type="button" data-close>Cancel</button><button class="btn primary" type="submit">Save project</button></footer></form>`;
    host.append(dialog);
    const form=dialog.querySelector('form');
    const list=form.querySelector('[data-indicators]');
    const trigger = document.activeElement;
    dialog.addEventListener('close', () => { dialog.remove(); if (trigger?.isConnected) trigger.focus({ preventScroll: true }); }, { once: true });
    dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dialog.close());
    dialog.querySelector('[data-add]').onclick=()=>{
      if(list.children.length>=50)return;
      list.insertAdjacentHTML('beforeend',indicatorRow());
      list.lastElementChild.querySelector('input').focus();
    };
    list.onclick=e=>{if(e.target.closest('[data-remove]'))e.target.closest('.infra-indicator').remove();};
    function calc(){form.querySelector('output').textContent=difference({target:form.elements.target.value,actual:form.elements.actual.value});}
    form.oninput=calc;calc();
    form.onsubmit=async e=>{
      e.preventDefault();
      const data=Object.fromEntries(new FormData(form));
      data.period=data.year+'-'+data.quarter;
      data.indicators=[...list.children].map(row=>Object.fromEntries(Object.keys(indicatorFields).map(k=>[k,row.querySelector(`[name="ind_${k}"]`).value])));
      if(record)Object.assign(data,{id:Number(r.id),revision:Number(r.revision)});
      const submit=form.querySelector('.primary');
      const notice = form.querySelector('[role="alert"]');
      notice.textContent = '';
      submit.disabled=true;
      try {await request('save',data);selected=data.period;dialog.close();await done('Project record saved.');}
      catch (error) { notice.textContent = error.message; notice.focus(); }
      finally {submit.disabled=false;}
    };
    dialog.showModal();
  }
  function manageImages(host,record,refresh) {
    const dialog=document.createElement('dialog');dialog.className='infra-dialog infra-image-dialog';dialog.setAttribute('aria-labelledby','infra-image-title');
    dialog.innerHTML=`<form><header><div><h2 id="infra-image-title">Manage Project Images</h2><p class="muted">${esc(record.title)} · ${esc(quarterLabel(record.period))}</p></div><button class="btn ghost" type="button" data-close aria-label="Close image manager">×</button></header><div class="infra-fields"><p>Images are attached to this quarterly project record. Add up to 10 JPEG, PNG, or WebP images, each up to 2 MB.</p><div class="infra-grid"><label>Image Type<select name="category"><option value="image">Project Image</option><option value="rendering">Architectural Rendering</option><option value="plan">Floor Plan</option><option value="progress">Progress Photo</option></select></label><label>Image Date (Optional)<input type="date" name="image_date"></label><label>Choose Image<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required></label></div><button type="submit" class="btn primary infra-upload">Add Image</button><p role="status" aria-live="polite" data-notice></p><h3>Uploaded Images</h3><div data-image-list></div></div><footer><button class="btn ghost" type="button" data-close>Done</button></footer></form>`;
    const trigger=document.activeElement;let changed=false;host.append(dialog);const form=dialog.querySelector('form'),notice=dialog.querySelector('[data-notice]'),list=dialog.querySelector('[data-image-list]');
    dialog.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>dialog.close());
    dialog.addEventListener('close',()=>{dialog.remove();if(changed)refresh('Project images updated.');else if(trigger?.isConnected)trigger.focus({preventScroll:true});},{once:true});
    const names={image:'Project Image',rendering:'Architectural Rendering',plan:'Floor Plan',progress:'Progress Photo'};
    async function load(){const response=await fetch('infrastructure_media_api.php?action=list',{cache:'no-store'});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not load images.');const images=data.images.filter(item=>Number(item.report_id)===Number(record.id));list.innerHTML=images.length?images.map(item=>`<div class="infra-uploaded-image"><img src="infrastructure_media_api.php?action=image&amp;id=${Number(item.id)}" alt=""><div><strong>${esc(names[item.category]||'Project Image')}</strong><p class="muted">${item.image_date?esc(item.image_date):'Date not provided'}</p></div><button type="button" class="btn ghost" data-remove-image="${Number(item.id)}" aria-label="Remove ${esc(names[item.category]||'project image')}">Remove</button></div>`).join(''):'<p class="muted">No uploaded images for this quarterly record.</p>';list.querySelectorAll('[data-remove-image]').forEach(button=>button.onclick=async()=>{if(!confirm('Remove this uploaded image? This cannot be undone.'))return;button.disabled=true;try{const response=await fetch('infrastructure_media_api.php?action=delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:Number(button.dataset.removeImage)})});const data=await response.json();if(!response.ok)throw Error(data.error||'Could not remove image.');changed=true;await load();notice.textContent='Image removed.';}catch(e){notice.textContent=e.message;button.disabled=false;}});}
    form.onsubmit=async event=>{event.preventDefault();const file=form.elements.image.files[0];if(!file||file.size>2097152){notice.textContent='Choose an image up to 2 MB.';return;}const button=form.querySelector('[type=submit]');button.disabled=true;notice.textContent='Uploading image…';try{const data=new FormData(form);data.set('report_id',String(record.id));const response=await fetch('infrastructure_media_api.php?action=upload',{method:'POST',body:data});const result=await response.json();if(!response.ok)throw Error(result.error||'Could not upload image.');changed=true;form.elements.image.value='';await load();notice.textContent='Image added.';}catch(e){notice.textContent=e.message;}finally{button.disabled=false;}};
    dialog.showModal();load().catch(e=>{notice.textContent=e.message;});
  }
  async function mount(root,manage) {
    selected = window.OME.readFilters({ quarter: '' }).quarter;
    let projectSearch='',progressFilter='';
    const section=document.createElement('div');
    section.className='infra-page';
    root.replaceChildren(section);
    let records=[],canEdit=false;
    async function refresh(notice='') {
      section.innerHTML='<div class="card" role="status">Loading infrastructure projects…</div>';
      try {
        const data=await request();
        if(!section.isConnected)return;
        records=data.records;canEdit=data.canEdit;
        try {const response=await fetch('infrastructure_media_api.php?action=list',{cache:'no-store'});if(!response.ok)throw Error();const media=await response.json();const byRecord=new Map();for(const image of media.images){const key=Number(image.report_id);if(!byRecord.has(key))byRecord.set(key,[]);byRecord.get(key).push(image);}records.forEach(record=>{record.images=byRecord.get(Number(record.id))||[];});}
        catch(_){notice=notice||'Project images could not be loaded. Other project data is available.';}
        if(section.isConnected)render(notice);
      } catch(e) {
        if (!section.isConnected) return;
        section.innerHTML=`<div class="card"><p role="alert">${esc(e.message)}</p><button class="btn ghost">Try again</button></div>`;
        section.querySelector('button').onclick=()=>refresh();
      }
    }
    function render(notice='') {
      const periods=[...new Set(records.map(r=>r.period))].sort().reverse();
      if(!periods.includes(selected))selected=periods[0]||'';
      const quarterRows=records.filter(r=>r.period===selected);
      const query=projectSearch.trim().toLocaleLowerCase();
      const rows=quarterRows.filter(r=>matchesProgress(r,progressFilter)&&[r.title,r.code].some(v=>String(v||'').toLocaleLowerCase().includes(query)));
      const editable=manage&&canEdit;
      window.OME.writeFilters({ quarter: selected });
      section.innerHTML=`<div class="section-head lic-page-head"><div><span class="lic-head-eyebrow">Office of Monitoring and Evaluation</span>
        <h2>${manage?'Manage Infrastructure Data':'Infrastructure Projects'}</h2><p class="muted">${manage?(editable?'Maintain the physical and financial accomplishment reported for each project and quarter.':'Read-only access to quarterly project records.'):'Track project spending and compare actual physical progress with the quarterly target.'}</p></div></div>
        <nav class="lic-subnav" aria-label="Infrastructure Projects pages"><a href="${base}" ${manage?'':'aria-current="page"'}>Project Dashboard</a>${window.OME.Store.user?.role==='viewer'?'':`<a href="${base}-manage" ${manage?'aria-current="page"':''}>Manage Data</a>`}</nav>
        <div class="ome-filter-panel infra-controls"><div class="ome-filter-fields"><label>Reporting Quarter<select data-quarter ${periods.length?'':'disabled'}>${periods.map(p=>`<option value="${esc(p)}" ${p===selected?'selected':''}>${esc(quarterLabel(p))}</option>`).join('')||'<option>No quarters available</option>'}</select></label><label>Search Project<input type="search" data-search value="${esc(projectSearch)}" placeholder="Project name or code"></label><label>Physical Progress<select data-progress>${[['','All progress'],['complete','100% Physical Progress'],['above','Above Target'],['on','On Target'],['below','Below Target'],['unreported','Not Reported']].map(([v,l])=>`<option value="${v}" ${v===progressFilter?'selected':''}>${l}</option>`).join('')}</select></label></div>
        <div class="ome-filter-actions"><button class="btn ghost" type="button" data-clear-filters>Clear Filters</button>${editable?'<button class="btn primary" type="button" data-new>Add project record</button><button class="btn ghost" type="button" data-trash>Recently Deleted</button>':''}</div></div>
        ${OMEUI.context(`${rows.length} of ${quarterRows.length} project records`, [quarterLabel(selected)])}
        <p class="infra-notice" role="status">${esc(notice)}</p>
        <p class="infra-source-note">Data Source: <strong>Infrastructure, Planning, and Design Office</strong> · ${esc(quarterLabel(selected))}${query||progressFilter?' · Filtered results':''}</p>
        ${rows.length&&!manage?overview(rows):''}
        ${manage?'':'<section class="card infra-panel ipg" data-gallery hidden></section>'}
        <section class="card infra-panel"><div class="infra-record-heading"><div><h3>Quarterly Project Records</h3>
        ${rows.length?'<p class="muted">Open a project for its schedule, spending, and remarks.</p>':''}</div>
        <p class="infra-source"><img src="img/ipdo-logo.jpg" width="72" height="72" alt=""><span>Data Source<strong>Infrastructure, Planning, and Design Office</strong></span></p></div>
        ${rows.length?`<div class="infra-record-columns"><span class="infra-column-label">Project</span><span class="infra-column-label">Endorsement</span>
        ${Object.keys(progressTerms).map(metricHelp).join('')}</div>${rows.map(r=>projectRecord(r,editable)).join('')}`:`<p>${quarterRows.length?'No projects match the selected filters.':'No project records are available for this quarter.'}</p>`}</section>
        <p class="muted small">Initial 2026 Q2 and Q3 records are also available in <a href="https://erpmes.rdc12.ph/form2agency" target="_blank" rel="noopener">RPMES Form 2</a>.</p>`;
      if(!manage)window.OMEInfraGallery.mount(section.querySelector('[data-gallery]'),rows);
      section.querySelectorAll('.infra-help').forEach(help=>{
        const button=help.querySelector('button');
        const reset=()=>help.removeAttribute('data-dismissed');
        help.addEventListener('pointerenter',reset);
        button.addEventListener('focus',reset);
        button.addEventListener('click',()=>{button.focus();reset();});
      });
      section.querySelector('[data-quarter]').onchange=e=>{selected=e.target.value;render();section.querySelector('[data-quarter]').focus({preventScroll:true});};
      section.querySelector('[data-progress]').onchange=e=>{progressFilter=e.target.value;render();section.querySelector('[data-progress]').focus({preventScroll:true});};
      section.querySelector('[data-search]').oninput=e=>{const cursor=e.target.selectionStart;projectSearch=e.target.value;render();const input=section.querySelector('[data-search]');input.focus({preventScroll:true});input.setSelectionRange(cursor,cursor);};
      section.querySelector('[data-clear-filters]').onclick=()=>{projectSearch='';progressFilter='';render();section.querySelector('[data-search]').focus({preventScroll:true});};
      if(!editable)return;
      section.querySelector('[data-trash]').onclick=event=>openTrash(event.currentTarget,section,refresh);
      section.querySelector('[data-new]').onclick=()=>editor(section,null,refresh);
      section.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>editor(section,rows.find(r=>String(r.id)===b.dataset.edit),refresh));
      section.querySelectorAll('[data-images]').forEach(b=>b.onclick=()=>manageImages(section,rows.find(r=>String(r.id)===b.dataset.images),refresh));
      section.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
        const r=rows.find(r=>String(r.id)===b.dataset.delete);
        if(!await window.omeConfirm({title:'Delete Quarterly Record?',message:`Move “${r.title}” from the ${r.period} report to Recently Deleted? You can restore it from Manage Data.`,action:'Delete record',destructive:true}))return;
        b.disabled=true;
        try {await request('delete',{id:Number(r.id),revision:Number(r.revision)});await refresh('Quarterly record moved to Recently Deleted.');}
        catch(error){section.querySelector('[role="status"]').textContent=error.message;b.disabled=false;}
      });
    }
    await refresh();
  }
  async function openTrash(trigger, section, refresh) {
    const dialog = document.createElement('dialog');
    dialog.className = 'infra-editor';
    dialog.setAttribute('aria-labelledby', 'infra-trash-title');
    dialog.innerHTML = '<div class="card"><div class="btn-row"><h3 id="infra-trash-title">Recently Deleted</h3><button class="btn ghost" type="button" data-close>Close</button></div><p role="status">Loading deleted records…</p><div data-records></div></div>';
    section.append(dialog);
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { dialog.remove(); if (trigger.isConnected) trigger.focus(); });
    dialog.showModal();
    const status = dialog.querySelector('[role="status"]');
    try {
      const { records } = await request('trash');
      if (!dialog.open) return;
      const date = new Intl.DateTimeFormat('en-US', {dateStyle:'long', timeZone:'Asia/Manila'});
      status.textContent = records.length ? `${records.length} restorable records` : 'There are no deleted records.';
      dialog.querySelector('[data-records]').innerHTML = records.map(record =>
        `<div class="infra-trash-row"><div><strong>${esc(record.title)}</strong><p class="muted small">${esc(record.period)} · Deleted ${date.format(new Date(record.deleted_at.replace(' ', 'T') + 'Z'))}</p></div>
        <button class="btn ghost" type="button" data-restore="${Number(record.report_id)}">Restore</button></div>`).join('');
      dialog.querySelectorAll('[data-restore]').forEach(button => button.onclick = async () => {
        button.disabled = true;
        try {
          await request('restore', { id:Number(button.dataset.restore) });
          dialog.close();
          await refresh('Quarterly record restored.');
          section.querySelector('[data-trash]')?.focus();
        } catch (error) { status.textContent = error.message; button.disabled = false; }
      });
    } catch (error) { status.textContent = error.message; }
  }
  document.addEventListener('keydown',event=>{
    if (event.key!=='Escape' || event.defaultPrevented) return;
    const visibleHelp=document.querySelectorAll('.infra-help:is(:hover,:focus-within):not([data-dismissed])');
    if (!visibleHelp.length) return;
    visibleHelp.forEach(help=>help.setAttribute('data-dismissed',''));
    event.preventDefault();
  });
  views.infrastructure=root=>mount(root,false);
  views['infrastructure-manage']=root=>mount(root,true);
})();
