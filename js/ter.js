(function () {
  'use strict';
  const O = window.OME;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let data, root, filters, page = 1, isManage = false;
  let terPage='summary';
  let facultyDetailsOpen=false;
  let facultyMode='summary',visibleQuestions=null,facultyPageSize=25;
  let questionTip=null, questionTipOwner=null;
  function exclusiveQuestionSection(details, section) {
    details.dataset.terQuestionSection=section;
    details.addEventListener('toggle',()=>{
      if(!details.open || !root.contains(details))return;
      if(section!=='faculty' && facultyMode==='questions' && root.querySelector('#ter-faculty-question-view')) {
        facultyMode='summary';
        renderResults();
      }
      root.querySelectorAll('details[data-ter-question-section][open]').forEach(other=>{
        if(other===details)return;
        if(other.dataset.terQuestionSection==='faculty')facultyDetailsOpen=false;
        other.open=false;
      });
    });
  }
  function hideQuestionTip() {
    if(questionTipOwner)questionTipOwner.removeAttribute('aria-describedby');
    questionTipOwner=null;
    if(questionTip)questionTip.hidden=true;
  }
  function positionQuestionTip() {
    if(!questionTipOwner||!questionTipOwner.isConnected){hideQuestionTip();return;}
    const rect=(questionTipOwner.closest('.ter-detail-score')||questionTipOwner.closest('td')||questionTipOwner).getBoundingClientRect(), width=questionTip.offsetWidth, height=questionTip.offsetHeight;
    if(rect.bottom<=0||rect.top>=window.innerHeight||rect.right<=0||rect.left>=window.innerWidth){hideQuestionTip();return;}
    const left=Math.max(8,Math.min(window.innerWidth-width-8,rect.left+rect.width/2-width/2));
    const above=rect.top-height-10>=8;
    questionTip.dataset.side=above?'above':'below';
    questionTip.style.left=left+'px';questionTip.style.top=(above?rect.top-height-10:rect.bottom+10)+'px';
    questionTip.style.setProperty('--ter-tip-arrow',Math.max(12,Math.min(width-12,rect.left+rect.width/2-left))+'px');
  }
  function showQuestionTip(button,question) {
    if(!questionTip) {
      questionTip=document.createElement('div');questionTip.className='ter-question-tooltip';questionTip.id='ter-question-tooltip';questionTip.setAttribute('role','tooltip');
      questionTip.innerHTML='<strong></strong><span></span>';document.body.append(questionTip);
      document.addEventListener('scroll',()=>{if(questionTipOwner)positionQuestionTip();},true);
      window.addEventListener('resize',()=>{if(questionTipOwner)positionQuestionTip();});
      document.addEventListener('pointerdown',event=>{if(questionTipOwner&&!(questionTipOwner.closest('td')||questionTipOwner).contains(event.target))hideQuestionTip();});
      document.addEventListener('keydown',event=>{if(event.key==='Escape')hideQuestionTip();});
    }
    hideQuestionTip();questionTipOwner=button;
    questionTip.querySelector('strong').textContent=`Question ${question.question_number}`;
    questionTip.querySelector('span').textContent=question.question_text;
    button.setAttribute('aria-describedby',questionTip.id);questionTip.hidden=false;
    positionQuestionTip();
  }
  let affiliationTip=null,affiliationTipOwner=null;
  function hideAffiliationTip(){
    if(affiliationTipOwner)affiliationTipOwner.removeAttribute('aria-describedby');
    affiliationTipOwner=null;if(affiliationTip)affiliationTip.hidden=true;
  }
  function positionAffiliationTip(){
    if(!affiliationTipOwner?.isConnected){hideAffiliationTip();return;}
    const rect=affiliationTipOwner.getBoundingClientRect();
    if(rect.bottom<=0||rect.top>=window.innerHeight||rect.right<=0||rect.left>=window.innerWidth){hideAffiliationTip();return;}
    const width=affiliationTip.offsetWidth,height=affiliationTip.offsetHeight,left=Math.max(8,Math.min(window.innerWidth-width-8,rect.left+rect.width/2-width/2)),above=rect.top-height-10>=8;
    affiliationTip.dataset.side=above?'above':'below';affiliationTip.style.left=left+'px';affiliationTip.style.top=(above?rect.top-height-10:rect.bottom+10)+'px';affiliationTip.style.setProperty('--ter-tip-arrow',Math.max(12,Math.min(width-12,rect.left+rect.width/2-left))+'px');
  }
  function showAffiliationTip(button){
    if(!affiliationTip){
      affiliationTip=document.createElement('div');affiliationTip.className='ter-question-tooltip ter-affiliation-tooltip';affiliationTip.id='ter-affiliation-tooltip';affiliationTip.setAttribute('role','tooltip');affiliationTip.innerHTML='<strong></strong><span></span><span></span>';document.body.append(affiliationTip);
      document.addEventListener('scroll',()=>{if(affiliationTipOwner)positionAffiliationTip();},true);
      window.addEventListener('resize',()=>{if(affiliationTipOwner)positionAffiliationTip();});
      document.addEventListener('pointerdown',event=>{if(affiliationTipOwner&&!affiliationTipOwner.contains(event.target))hideAffiliationTip();});
      document.addEventListener('keydown',event=>{if(event.key==='Escape')hideAffiliationTip();});
    }
    hideAffiliationTip();affiliationTipOwner=button;const spans=affiliationTip.querySelectorAll('span'),kind=button.dataset.affiliationKind;affiliationTip.querySelector('strong').textContent=kind==='faculty'?'Faculty Affiliation':kind==='department'?'Department Affiliation':'College / Institute';spans[0].textContent='College: '+button.dataset.college;spans[1].hidden=!button.dataset.department;spans[1].textContent=button.dataset.department?'Department: '+button.dataset.department:'';button.setAttribute('aria-describedby',affiliationTip.id);affiliationTip.hidden=false;positionAffiliationTip();
  }
  document.addEventListener('pointerover',e=>{const button=e.target.closest?.('.ter-affiliation-trigger');if(button&&e.pointerType==='mouse'&&button!==affiliationTipOwner)showAffiliationTip(button);});
  document.addEventListener('pointerout',e=>{const button=e.target.closest?.('.ter-affiliation-trigger');if(button&&button===affiliationTipOwner&&!button.contains(e.relatedTarget)&&!button.matches(':focus-visible'))hideAffiliationTip();});
  document.addEventListener('focusin',e=>{const button=e.target.closest?.('.ter-affiliation-trigger');if(button&&button.matches(':focus-visible'))showAffiliationTip(button);});
  document.addEventListener('focusout',e=>{if(e.target===affiliationTipOwner)hideAffiliationTip();});
  document.addEventListener('click',e=>{const button=e.target.closest?.('.ter-affiliation-trigger');if(button)showAffiliationTip(button);});
  const highlightQuestions={college:false,department:false,faculty:false};
  const questionSort={college:{key:'overall',direction:'desc'},department:{key:'overall',direction:'desc'},faculty:{key:'overall',direction:'desc'}};
  function sortHeader(scope,key,label,description=label) {
    const state=questionSort[scope],active=state.key===key;
    const direction=active?state.direction:null;
    return `<th scope="col" class="ter-sort-heading"${scope==='faculty'&&key.startsWith('q')?' data-question-col="'+key.slice(1)+'"':''}${active?' aria-sort="'+(direction==='asc'?'ascending':'descending')+'"':''}><button type="button" class="ter-sort-button" data-sort-scope="${scope}" data-sort-key="${key}" aria-label="Sort by ${esc(description)}"><span>${esc(label)}</span><span class="ter-sort-icon" aria-hidden="true">${active?(direction==='asc'?'▲':'▼'):'↕'}</span></button></th>`;
  }
  function nextSort(scope,key) {
    const current=questionSort[scope];
    questionSort[scope]={key,direction:current.key===key?(current.direction==='desc'?'asc':'desc'):(key==='name'||key==='college'||key==='department'?'asc':'desc')};
  }
  const graphPage={college:1,department:1};
  let graphMobile=window.innerWidth<=600;
  let trendObservers=[];
  const avg = values => values.length ? values.reduce((a,b) => a + b, 0) / values.length : 0;
  const score = record => avg(record.scores.map(Number));
  const fmt = value => Number(value).toFixed(2);
  const unique = values => [...new Set(values)].sort((a,b) => a.localeCompare(b));
  function compareFaculty(a,b,periodOrder) {
    const {key,direction}=questionSort.faculty;
    const name=r=>r.last_name+', '+r.first_name;
    const value=r=>{
      if(key==='period')return periodOrder.get(String(r.period_id)) ?? -1;
      if(key==='name')return name(r);
      if(key==='college'||key==='department')return r[key];
      return key==='overall'?score(r):Number(r.scores[Number(key.slice(1))]);
    };
    const x=value(a),y=value(b),primary=typeof x==='string'?x.localeCompare(y):x-y;
    return (direction==='asc'?primary:-primary)||name(a).localeCompare(name(b))||Number(a.id)-Number(b.id);
  }
  async function request(action, body) {
    let res;
    try {res=await fetch('ter_api.php?action=' + action, {method:body ? 'POST':'GET', credentials:'same-origin', cache:'no-store', headers:body ? {'Content-Type':'application/json'} : {}, body:body ? JSON.stringify(body) : undefined});}
    catch (_) {const error=new Error(body?'The connection ended before the server confirmed the save. Check Manage Data before retrying.':'Could not connect to the server. Check your connection and try again.');error.code='connection_error';error.outcomeUnknown=!!body;throw error;}
    let text;
    try {text=await res.text();} catch (_) {const error=new Error(body?'The server response was interrupted before the save could be confirmed. Check Manage Data before retrying.':'The server response was interrupted. Please try again.');error.code='connection_error';error.outcomeUnknown=!!body;throw error;}
    let result;
    try {result=JSON.parse(text);} catch (_) {
      const challenge=/\/aes\.js|__test\s*=|this site requires javascript/i.test(text);
      const error=new Error(challenge?'The hosting security check interrupted the request. Open OME in a new tab to refresh access, then return to this review. Check Manage Data before trying to save again.':`The server returned a web page instead of a result (HTTP ${res.status}). The save was not confirmed; check Manage Data before trying again.`);
      error.code=challenge?'hosting_challenge':'unexpected_response';error.outcomeUnknown=!!body;throw error;
    }
    if (!res.ok) {const error=new Error(result?.error||`Request failed (HTTP ${res.status}).`);error.code='server_error';throw error;}
    if(!result||typeof result!=='object'||Array.isArray(result)){const error=new Error('The server returned an unexpected result. Check Manage Data before trying again.');error.code='unexpected_response';error.outcomeUnknown=!!body;throw error;}
    return result;
  }
  function options(values, selected, allLabel) { return `<option value="">${esc(allLabel)}</option>` + values.map(v => `<option value="${esc(v)}" ${v===selected?'selected':''}>${esc(v)}</option>`).join(''); }
  function matchesPeriod(record,period){return period==='all'||Number(record.period_id)===Number(period);}
  function filtered() { return data.records.filter(r => matchesPeriod(r,filters.period) && (!filters.college || r.college === filters.college) && (!filters.department || r.department === filters.department) && (terPage==='performance' || !filters.search || (r.first_name+' '+r.last_name).toLowerCase().includes(filters.search.toLowerCase()))); }
  function orderedPeriods(){
    const semesterOrder=s=>/first|1st|^1$/i.test(s)?1:/second|2nd|^2$/i.test(s)?2:/summer|midyear|mid-year/i.test(s)?3:4;
    return [...data.periods].sort((a,b)=>String(a.school_year).localeCompare(String(b.school_year))||semesterOrder(a.semester)-semesterOrder(b.semester)||String(a.semester).localeCompare(String(b.semester))||Number(a.id)-Number(b.id));
  }
  function collegeTrendColor(name){
    const normalized=String(name||'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
    const colors={
      'COED':'#201287','COLLEGE OF EDUCATION':'#201287',
      'COE':'#D45B00','COLLEGE OF ENGINEERING':'#D45B00',
      'COA':'#16642C','COLLEGE OF AGRICULTURE':'#16642C',
      'CSSH':'#B50916','COLLEGE OF SOCIAL SCIENCES AND HUMANITIES':'#B50916',
      'CNSM':'#581017','COLLEGE OF NATURAL SCIENCES AND MATHEMATICS':'#581017',
      'CBAA':'#A36B00','COLLEGE OF BUSINESS ADMINISTRATION AND ACCOUNTANCY':'#A36B00',
      'CFAS':'#007EAF','COLLEGE OF FISHERIES AND AQUATIC SCIENCES':'#007EAF',
      'IIAIS':'#730D19','INSTITUTE OF ISLAMIC ARABIC AND INTERNATIONAL STUDIES':'#730D19',
      'CHS':'#A22B88','COLLEGE OF HEALTH SCIENCES':'#A22B88',
      'COL':'#5300A0','COLLEGE OF LAW':'#5300A0'
    };
    return colors[normalized]||'#52606D';
  }
  function readableCollegeColor(name){
    const original=collegeTrendColor(name),rgb=[1,3,5].map(i=>parseInt(original.slice(i,i+2),16));
    const luminance=values=>values.reduce((sum,c,i)=>{const s=c/255;return sum+[0.2126,0.7152,0.0722][i]*(s<=0.04045?s/12.92:Math.pow((s+0.055)/1.055,2.4));},0);
    while((1.05/(luminance(rgb)+0.05))<4.5)for(let i=0;i<3;i++)rgb[i]=Math.floor(rgb[i]*0.94);
    return '#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
  }
  function departmentLink(department,college){
    const params=new URLSearchParams({period:filters.period,college,department});
    const label=`View faculty records for ${department}, ${college}`;
    return `<a class="ter-chart-filter" href="#/ter-faculty?${esc(params)}" aria-label="${esc(label)}">${esc(department)}</a>`;
  }
  function facultyPeriodLabel(periodId){
    if(filters.period!=='all')return '';
    const period=data.periods.find(p=>Number(p.id)===Number(periodId));
    return period?`<small class="ter-faculty-affiliation">${esc(period.semester)} · SY ${esc(period.school_year)}</small>`:'';
  }
  function affiliationName(label,college,department,kind){
    if(kind==='department')return departmentLink(department,college);
    const description=kind==='college'?'college information':'college and department';
    return '<button type="button" class="ter-affiliation-trigger" style="color:'+readableCollegeColor(college)+'" data-affiliation-kind="'+kind+'" data-college="'+esc(college)+'" data-department="'+esc(department||'')+'" aria-label="Show '+description+' for '+esc(label)+'">'+esc(label)+'</button>';
  }
  function coloredName(label,college){return '<span class="ter-affiliation-name">'+esc(label)+'</span>';}
  function openFacultyDetail(recordId){
    const selected=data.records.find(r=>Number(r.id)===Number(recordId));if(!selected)return;
    const normalize=name=>String(name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
    const matching=data.records.filter(r=>normalize(r.first_name)===normalize(selected.first_name)&&normalize(r.last_name)===normalize(selected.last_name));
    const periods=orderedPeriods(),periodIndex=new Map(periods.map((p,i)=>[String(p.id),i])),periodLabels=new Map(periods.map(p=>[String(p.id),p.semester+' · SY '+p.school_year]));
    matching.sort((a,b)=>(periodIndex.get(String(b.period_id))??-1)-(periodIndex.get(String(a.period_id))??-1)||Number(a.id)-Number(b.id));
    const originalFocus=document.activeElement,dialog=document.createElement('dialog');dialog.className='ter-dialog ter-person-dialog';dialog.setAttribute('aria-labelledby','ter-person-title');
    dialog.innerHTML='<div class="ter-person-head"><div><p class="ter-person-eyebrow">Faculty Performance</p><h2 id="ter-person-title"></h2></div><button type="button" class="ter-person-close" aria-label="Close faculty details">×</button></div><div class="ter-person-content"><p class="ter-person-match-note">History is matched by name. Identical names may belong to different people; check affiliations.</p><label class="ter-person-period">Reporting period <select aria-label="Select faculty record"></select></label><div class="ter-person-overview"></div><h3>Question Scores</h3><p class="small muted">Scores below 85 are failing.</p><div class="ter-person-scores"></div><h3>Reporting Period History</h3><div class="ter-person-history"></div></div>';
    root.append(dialog);dialog.querySelector('#ter-person-title').textContent=selected.last_name+', '+selected.first_name;
    const select=dialog.querySelector('select');select.innerHTML=matching.map(r=>'<option value="'+Number(r.id)+'">'+esc(periodLabels.get(String(r.period_id))||'Unknown period')+' — '+esc(r.college)+' · '+esc(r.department)+'</option>').join('');select.value=String(selected.id);
    function drawDetail(){
      const r=matching.find(item=>String(item.id)===select.value);if(!r)return;
      dialog.querySelector('.ter-person-overview').innerHTML='<div><span>College / Institute</span><strong>'+esc(r.college)+'</strong></div><div><span>Department</span><strong>'+esc(r.department)+'</strong></div><div><span>Average / 100</span><strong>'+fmt(score(r))+'</strong></div>';
      dialog.querySelector('.ter-person-scores').innerHTML=data.questions.map((q,i)=>{const raw=r.scores?.[i],valid=raw!==null&&raw!==undefined&&raw!==''&&Number.isFinite(Number(raw)),value=valid?Number(raw):null;return '<div class="ter-person-score"><span>Q'+Number(q.question_number)+' · '+esc(q.question_text)+'</span><strong>'+ (valid?fmt(value):'—')+'</strong>'+(valid&&value<85?'<small>Below 85</small>':'')+'</div>';}).join('');
      dialog.querySelector('.ter-person-history').innerHTML='<table><thead><tr><th>Reporting Period</th><th>College / Institute</th><th>Department</th><th>Average / 100</th><th>Details</th></tr></thead><tbody>'+matching.map(item=>'<tr><td>'+esc(periodLabels.get(String(item.period_id))||'Unknown period')+'</td><td>'+esc(item.college)+'</td><td>'+esc(item.department)+'</td><td>'+fmt(score(item))+'</td><td><button type="button" data-person-record="'+Number(item.id)+'" '+(Number(item.id)===Number(r.id)?'disabled':'')+'>'+(Number(item.id)===Number(r.id)?'Selected':'View scores')+'</button></td></tr>').join('')+'</tbody></table>';
    }
    select.onchange=drawDetail;dialog.querySelector('.ter-person-history').onclick=e=>{const button=e.target.closest('[data-person-record]');if(button){select.value=button.dataset.personRecord;drawDetail();select.focus({preventScroll:true});}};
    dialog.querySelector('.ter-person-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{dialog.remove();if(originalFocus?.isConnected)originalFocus.focus({preventScroll:true});});drawDetail();dialog.showModal();
  }
  function renderTrends(records,requestedScope,target){
    const host=target||root.querySelector('#ter-trends');
    if((terPage==='performance'||terPage==='summary')&&!requestedScope){
      host.innerHTML='<div class="ter-trend-college"></div><div class="ter-trend-department"></div>'+(terPage==='summary'?'<div class="ter-trend-question ter-trend-department"></div>':'');
      renderTrends(records,'college',host.querySelector('.ter-trend-college'));
      renderTrends(records,'department',host.querySelector('.ter-trend-department'));
      if(terPage==='summary')renderTrends(records,'question',host.querySelector('.ter-trend-question'));
      return;
    }
    const periods=orderedPeriods(),scope=terPage==='faculty'?'faculty':(requestedScope||'college');
    const key=r=>scope==='faculty'?JSON.stringify([r.last_name,r.first_name,r.college,r.department]):scope==='department'?JSON.stringify([r.college,r.department]):r.college;
    const label=r=>scope==='faculty'?r.last_name+', '+r.first_name+' · '+r.college+' · '+r.department:scope==='department'?r.department:r.college;
    const groupsMap=new Map();
    if(scope==='question'){
      data.questions.forEach((question,index)=>{const byPeriod=new Map();for(const r of records){const raw=r.scores?.[index];if(raw===null||raw===undefined||raw===''||!Number.isFinite(Number(raw)))continue;const id=String(r.period_id);if(!byPeriod.has(id))byPeriod.set(id,[]);byPeriod.get(id).push(Number(raw));}groupsMap.set(String(index),{label:'Q'+Number(question.question_number),questionIndex:index,byPeriod});});
    }else for(const r of records){const k=key(r);if(!groupsMap.has(k))groupsMap.set(k,{key:k,label:label(r),facultyName:r.last_name+', '+r.first_name,college:r.college,department:r.department,recordId:r.id,byPeriod:new Map()});const by=groupsMap.get(k).byPeriod,id=String(r.period_id);if(!by.has(id))by.set(id,[]);by.get(id).push(score(r));}
    const groups=[...groupsMap.values()].sort((a,b)=>scope==='question'?Number(data.questions[a.questionIndex].question_number)-Number(data.questions[b.questionIndex].question_number):a.label.localeCompare(b.label));
    host.innerHTML='<h3>'+(scope==='question'?'Question':scope==='faculty'?'Faculty':scope==='department'?'Department':'College / Institute')+' Performance Trends Across Reporting Periods</h3><p class="small muted">Reporting periods run from left to right. Each row shows '+(scope==='question'?'the average score for one question among matching faculty records':'the scores for one '+(scope==='faculty'?'faculty member':scope==='department'?'department':'college / institute'))+'. Missing periods are left blank; changes in faculty membership can affect comparisons.</p><div class="ter-trend-chart"></div>';
    if(!groups.length){host.querySelector('.ter-trend-chart').innerHTML='<p class="muted">No records match these filters.</p>';return;}
    const area=host.querySelector('.ter-trend-chart');
    let trendPage=1,trendSort='name';const trendPageSize=scope==='question'?Math.max(1,groups.length):10;
    const controls=document.createElement('div');controls.className='ter-trend-controls';controls.innerHTML='<label>Sort by <select aria-label="Sort trend rows"><option value="name">Name</option><option value="latest">Latest period score</option><option value="change">Change between latest periods</option></select></label><div><button type="button" data-trend-prev aria-label="Previous trend page">&lt;</button> <span data-trend-count></span> <button type="button" data-trend-next aria-label="Next trend page">&gt;</button></div>';host.insertBefore(controls,area);
    controls.querySelector('select').onchange=e=>{trendSort=e.target.value;trendPage=1;drawTrend();};
    controls.querySelector('[data-trend-prev]').onclick=()=>{trendPage--;drawTrend();};controls.querySelector('[data-trend-next]').onclick=()=>{trendPage++;drawTrend();};
    function drawTrend(){
      const value=(g,p)=>{const v=g.byPeriod.get(String(p?.id));return v?.length?avg(v):null;};
      const ordered=groups.map((_,i)=>i).sort((a,b)=>{if(trendSort==='name')return a-b;const latest=periods[periods.length-1],previous=periods[periods.length-2],av=value(groups[a],latest),bv=value(groups[b],latest),ap=value(groups[a],previous),bp=value(groups[b],previous),x=trendSort==='change'?(av===null||ap===null?null:av-ap):av,y=trendSort==='change'?(bv===null||bp===null?null:bv-bp):bv;return x===null?(y===null?a-b:1):y===null?-1:y-x||a-b;});
      const pages=Math.max(1,Math.ceil(ordered.length/trendPageSize));trendPage=Math.min(Math.max(1,trendPage),pages);const selected=ordered.slice((trendPage-1)*trendPageSize,trendPage*trendPageSize);
      controls.querySelector('[data-trend-count]').textContent='Showing '+((trendPage-1)*trendPageSize+1)+'–'+Math.min(trendPage*trendPageSize,ordered.length)+' of '+ordered.length;controls.querySelector('[data-trend-prev]').disabled=trendPage===1;controls.querySelector('[data-trend-next]').disabled=trendPage===pages;
      if(!selected.length){area.innerHTML='<p class="muted">Select at least one item to compare.</p>';return;}
      const allValues=ordered.flatMap(idx=>periods.map(p=>{const v=groups[idx].byPeriod.get(String(p.id));return v?.length?avg(v):null;}).filter(v=>v!==null));
      if(!allValues.length){area.innerHTML='<p class="muted">No scores are available for the selected groups.</p>';return;}
      const min=Math.max(0,Math.floor((Math.min(...allValues)-1)/5)*5),max=Math.min(100,Math.ceil((Math.max(...allValues)+1)/5)*5),span=Math.max(1,max-min),width=Math.max(periods.length*160,area.clientWidth-282),periodWidth=width/periods.length,x=i=>(i+.5)*periodWidth,y=v=>72-(v-min)/span*44;
      const tableRows=[];
      const rows=selected.map(idx=>{const g=groups[idx],color=scope==='question'?'#720455':collegeTrendColor(g.college),values=periods.map(p=>{const scores=g.byPeriod.get(String(p.id));return scores?.length?avg(scores):null;});let segment=[],lines='',points='';
        const flush=()=>{if(segment.length>1)lines+='<polyline fill="none" stroke="'+color+'" stroke-width="2.5" pathLength="1" points="'+segment.join(' ')+'"/>';segment=[];};
        values.forEach((v,i)=>{if(v===null){flush();points+='<text x="'+x(i)+'" y="53" text-anchor="middle" fill="#777" font-size="14">—</text>';return;}segment.push(x(i)+','+y(v));points+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4.5" fill="'+color+'"/><text x="'+x(i)+'" y="'+(y(v)-9)+'" text-anchor="middle" fill="#3e1534" font-size="13" font-weight="600">'+fmt(v)+'</text>';});flush();
        const affiliation=scope==='department'?' · '+g.college:'',labelColor=(scope==='department'||scope==='faculty')?readableCollegeColor(g.college):color;
        const fullQuestion=scope==='question'?g.label+' · '+String(data.questions[g.questionIndex].question_text||''):'';
        const unitButton=scope==='question'?'<span class="ter-trend-question-text">'+esc(fullQuestion)+'</span>':scope==='college'?coloredName(g.label,g.college):scope==='faculty'?'<button type="button" class="ter-person-link" data-faculty-detail="'+Number(g.recordId)+'">'+esc(g.facultyName)+'</button>':affiliationName(g.label,g.college,g.department,scope);
        const comparisonLabel=unitButton;
        tableRows.push('<tr><th scope="row"'+(scope==='department'?' title="'+esc(g.college)+'"':'')+'>'+comparisonLabel+'</th>'+values.map(v=>'<td>'+(v===null?'—':fmt(v))+'</td>').join('')+'</tr>');
        return '<tr><th scope="row"><span class="ter-trend-swatch" style="background:'+(scope==='question'?color:readableCollegeColor(g.college))+'" aria-hidden="true"></span>'+unitButton+'</th><td colspan="'+periods.length+'"><svg viewBox="0 0 '+width+' 100" width="'+width+'" height="100" role="img" aria-label="'+esc((fullQuestion||g.label)+affiliation)+': '+esc(values.map((v,i)=>periods[i].semester+' '+periods[i].school_year+' '+(v===null?'no data':fmt(v))).join(', '))+'">'+lines+points+'</svg></td></tr>';
      });
      const headers=periods.map(p=>'<th scope="col">'+esc(p.semester)+'<br>'+esc(p.school_year)+'</th>').join('');
      const detailsOpen=area.querySelector('details')?.open||false,scrollLeft=area.querySelector('.ter-trend-scroll')?.scrollLeft||0;
      if(affiliationTipOwner&&area.contains(affiliationTipOwner))hideAffiliationTip();
      if(questionTipOwner&&area.contains(questionTipOwner))hideQuestionTip();
      const colleges=scope==='department'||scope==='faculty'?unique(groups.map(g=>g.college)):[],key=colleges.length?'<div class="ter-college-key"><strong>College Color Guide</strong><ul>'+colleges.map(college=>'<li><span class="ter-trend-swatch" style="background:'+readableCollegeColor(college)+'" aria-hidden="true"></span>'+esc(college)+'</li>').join('')+'</ul></div>':'';
      const nameHint=scope==='department'?'Select a department to view its faculty records.':scope==='faculty'?'Select a faculty name to view question scores and reporting history.':'';
      area.innerHTML='<p class="small muted">Scores use the same '+fmt(min)+'–'+fmt(max)+' scale within each row; labels show the exact averages out of 100. The scale is narrowed to make changes easier to see.</p>'+(nameHint ? '<p class="small muted">'+nameHint+'</p>' : '')+key+'<div class="ter-trend-scroll" role="region" aria-label="Trend chart by reporting period" tabindex="0"><table class="ter-trend-matrix" style="min-width:'+(280+periods.length*160)+'px"><colgroup><col class="ter-trend-name-col">'+periods.map(()=>'<col class="ter-trend-period-col">').join('')+'</colgroup><thead><tr><th scope="col">'+(scope==='question'?'Question':scope==='faculty'?'Faculty':scope==='department'?'Department':'College / Institute')+'</th>'+headers+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div><details class="ter-comparison-details" '+(detailsOpen?'open':'')+'><summary>View Comparison Data</summary><div class="ter-trend-scroll" role="region" aria-label="Comparison data by reporting period" tabindex="0"><table class="ter-comparison-table" style="min-width:'+(280+periods.length*160)+'px"><colgroup><col class="ter-comparison-name-col">'+periods.map(()=>'<col>').join('')+'</colgroup><thead><tr><th scope="col">'+(scope==='question'?'Question':scope==='faculty'?'Faculty':scope==='department'?'Department':'College / Institute')+'</th>'+headers+'</tr></thead><tbody>'+tableRows.join('')+'</tbody></table></div></details>';
      area.querySelector('.ter-trend-scroll').scrollLeft=scrollLeft;
    }
    drawTrend();
    if(scope==='faculty')area.addEventListener('click',event=>{const button=event.target.closest('[data-faculty-detail]');if(button)openFacultyDetail(button.dataset.facultyDetail);});
    if(window.ResizeObserver){let lastWidth=area.clientWidth;const observer=new ResizeObserver(()=>{if(!area.isConnected){observer.disconnect();return;}const nextWidth=area.clientWidth;if(nextWidth&&Math.abs(nextWidth-lastWidth)>1){lastWidth=nextWidth;drawTrend();}});observer.observe(area);trendObservers.push(observer);}
  }
  function groups(records, key) {
    const map = new Map(); records.forEach(r => { const name = r[key]; if (!map.has(name)) map.set(name, []); map.get(name).push(score(r)); });
    return [...map].map(([name, values])=>({name, n:values.length, value:avg(values)})).sort((a,b)=>b.value-a.value || a.name.localeCompare(b.name));
  }
  function departmentGroups(records) {
    const colleges=new Map();
    records.forEach(record=>{let departments=colleges.get(record.college);if(!departments){departments=new Map();colleges.set(record.college,departments);}if(!departments.has(record.department))departments.set(record.department,[]);departments.get(record.department).push(score(record));});
    return [...colleges].flatMap(([college,departments])=>[...departments].map(([name,values])=>({name,college,n:values.length,value:avg(values)}))).sort((a,b)=>b.value-a.value||a.college.localeCompare(b.college)||a.name.localeCompare(b.name));
  }
  function renderGraph(target, items, scope) {
    if(!items.length){target.innerHTML='<p class="muted">No records match these filters.</p>';return;}
    const values=items.map(item=>item.value);
    let min=Math.max(0,Math.floor((Math.min(...values)-1)/5)*5), max=Math.min(100,Math.ceil((Math.max(...values)+1)/5)*5);
    if(max-min<5){min=Math.max(0,max-5);max=Math.min(100,min+5);}
    const department=scope==='department';
    const ordered=department?[...items].sort((a,b)=>a.college.localeCompare(b.college)||b.value-a.value||a.name.localeCompare(b.name)):items;
    let previousCollege='';
    const rows=ordered.map((item,index)=>{
      const group=department&&previousCollege!==item.college;
      previousCollege=item.college;
      const color=collegeTrendColor(department?item.college:item.name);
      const name=department?departmentLink(item.name,item.college):`<button class="ter-chart-filter" type="button" data-ter-group="${index}" aria-label="Filter to ${esc(item.name)}">${esc(item.name)}</button>`;
      return `${group?`<li class="ter-dot-group">${esc(item.college)}</li>`:''}<li class="ter-dot-row"><span class="ter-dot-label">${name} <small>(${item.n})</small></span><span class="ter-dot-track" aria-hidden="true"><span class="ter-dot" style="left:${Math.max(0,Math.min(100,(item.value-min)/(max-min)*100))}%;background:${color}"></span></span><strong>${fmt(item.value)}</strong><span class="ter-sr-only">${fmt(item.value)} out of 100; ${item.n} faculty members</span></li>`;
    }).join('');
    const hint=department?'Select a department to view its faculty records.':'Select a name to filter the dashboard.';
    target.innerHTML=`<p class="small muted">${hint}</p><div class="ter-dot-chart" role="group" aria-label="${department?'Department':'College'} averages from ${min} to ${max} out of 100"><div class="ter-dot-axis"><span></span><div><span>${min}</span><span>${fmt((min+max)/2)}</span><span>${max}</span></div><span>Score</span></div><ul>${rows}</ul></div>`;
    target.querySelectorAll('[data-ter-group]').forEach(button=>button.onclick=()=>{
      root.querySelector('#ter-period').value=filters.period;
      setColleges();
      const search=root.querySelector('#ter-search');
      if(search)search.value=filters.search;
      root.querySelector('#ter-college').value=ordered[Number(button.dataset.terGroup)].name;
      setDepartments();
      root.querySelector('#ter-filter').requestSubmit();
      root.querySelector('#ter-applied-context')?.focus({preventScroll:true});
    });
  }
  function renderHeatmap(target, records, scope='college', aggregateRecords=records) {
    if(questionTipOwner&&target.contains(questionTipOwner))hideQuestionTip();
    if(!records.length){target.innerHTML='<p class="muted">No records match these filters.</p>';return;}
    const faculty=scope==='faculty', department=scope==='department';
    const scopeLabel=faculty?'faculty member':department?'department':'college / institute';
    const units=faculty?[]:department?departmentGroups(records):groups(records,'college');
    const rows=faculty ? records.map(record=>({unit:{name:record.last_name+', '+record.first_name,college:record.college,department:record.department,id:record.id,periodId:record.period_id},values:[...data.questions.map((q,i)=>Number(record.scores[i])),score(record)]})) : units.map(unit=>{const members=records.filter(r=>department?r.department===unit.name&&r.college===unit.college:r.college===unit.name);return {unit,values:[...data.questions.map((q,i)=>avg(members.map(r=>Number(r.scores[i])))),unit.value]};});
    if(!faculty) {
      const {key,direction}=questionSort[scope];
      rows.sort((a,b)=>{
        const x=key==='name'?a.unit.name:key==='overall'?a.values[a.values.length-1]:a.values[Number(key.slice(1))];
        const y=key==='name'?b.unit.name:key==='overall'?b.values[b.values.length-1]:b.values[Number(key.slice(1))];
        const primary=typeof x==='string'?x.localeCompare(y):x-y;
        return (direction==='asc'?primary:-primary)||a.unit.name.localeCompare(b.unit.name)||(a.unit.college||'').localeCompare(b.unit.college||'');
      });
    }
    const totalRow={unit:{name:'Total Average'},values:[...data.questions.map((q,i)=>avg(aggregateRecords.map(r=>Number(r.scores[i])))),avg(aggregateRecords.map(score))],markers:new Map()};
    // The lowest failing score in this table anchors red; 85 and 100 stay fixed.
    const lowest=Math.min(85,...rows.flatMap(row=>row.values).filter(Number.isFinite));
    const thresholdPosition=(85-lowest)/(100-lowest)*100;
    const gradient=lowest<85
      ? 'linear-gradient(to right,#a71f2e 0%,#fcc4bd '+Math.max(0,thresholdPosition-.001)+'%,#ffcb96 '+thresholdPosition+'%,#e7efba '+((thresholdPosition+100)/2)+'%,#66aa7c 100%)'
      : 'linear-gradient(to right,#ffcb96 0%,#e7efba 50%,#66aa7c 100%)';
    rows.forEach(row=>{
      const questions=data.questions.map((q,i)=>({index:i,number:Number(q.question_number),value:Number(fmt(row.values[i]))}));
      const numRanks=Math.min(3,Math.floor(questions.length/2));
      row.allEqual=questions.every(q=>q.value===questions[0]?.value);
      const top=highlightQuestions[scope] && !row.allEqual ? [...questions].sort((a,b)=>b.value-a.value||a.number-b.number).slice(0,numRanks) : [];
      const used=new Set(top.map(q=>q.index));
      const bottom=highlightQuestions[scope] && !row.allEqual ? [...questions].filter(q=>!used.has(q.index)).sort((a,b)=>a.value-b.value||a.number-b.number).slice(0,numRanks) : [];
      row.markers=new Map([...top.map((q,i)=>[q.index,{kind:'top',rank:i+1}]),...bottom.map((q,i)=>[q.index,{kind:'bottom',rank:i+1}])]);
    });
    function cell(value,index,row,rowIndex) {
      const numeric=Number(value),passing=numeric>=85;
      // Keep the displayed value below 85 if rounding would suggest a pass.
      const displayed=!passing&&Number(fmt(numeric))>=85?(Math.floor(numeric*10000)/10000).toFixed(4):fmt(numeric);
      const from=!passing?[167,31,46]:numeric<92.5?[255,203,150]:[231,239,186];
      const to=!passing?[252,196,189]:numeric<92.5?[231,239,186]:[102,170,124];
      const amount=!passing?Math.min(1,Math.max(0,(numeric-lowest)/(85-lowest))):numeric<92.5?Math.min(1,Math.max(0,(numeric-85)/7.5)):Math.min(1,Math.max(0,(numeric-92.5)/7.5));
      const rgb=from.map((n,i)=>Math.round(n+(to[i]-n)*amount));
      const linear=rgb.map(c=>{const v=c/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);});
      const light=.2126*linear[0]+.7152*linear[1]+.0722*linear[2], ink=(light+.05)/.05 > 1.05/(light+.05)?'#000':'#fff';
      const mark=row.markers.get(index);
      const question=data.questions[index], content=`${displayed}${mark?`<span class="ter-cell-rank">${mark.kind==='top'?'▲ Top':'▼ Bottom'} ${mark.rank}</span>`:''}`;
      return `<td ${faculty&&question?`data-question-col="${index}"`:""} data-status="${passing?'passing':'failing'}"${mark?` class="ter-highlight-${mark.kind}"`:''} style="background-color:rgb(${rgb.join(',')});color:${ink}">${question?`<button type="button" class="ter-question-cell" data-question="${index}" data-row="${rowIndex}" aria-label="${esc(`${row.unit.name}, question ${question.question_number}, score ${displayed}, ${passing?'passing':'failing'}. View question`)}">${content}</button>`:`${content}<span class="ter-sr-only"> ${passing?'passing':'failing'}</span>`}</td>`;
    }
    const rankingText=highlightQuestions[scope]?`<p class="ter-rank-note" role="status">Top and bottom questions are calculated separately for each ${scopeLabel}. Ties are ordered by question number. Rows with equal scores have no highlights.</p>`:'';
    const toggleLabel=`Highlight top 3 and bottom 3 questions for each ${scopeLabel}`;
    target.innerHTML=`<div class="ter-heatmap-controls"><div class="ter-heatmap-legend"><span class="ter-heatmap-legend-title">Score scale · Passing score: 85 / 100</span><div class="ter-temperature-gradient" style="background:${gradient}" role="img" aria-label="Score scale from ${fmt(lowest)} to 100: scores below 85 fail; passing scores progress from orange at 85 to green at 100"><span class="ter-temperature-marker" style="left:${thresholdPosition}%" aria-hidden="true"></span></div><div class="ter-temperature-labels"><span>${fmt(lowest)}</span><span>100</span></div></div><label class="ter-highlight-toggle"><input type="checkbox" class="ter-highlight-questions" ${highlightQuestions[scope]?'checked':''}> ${toggleLabel}</label></div><p class="small muted">The red scale adjusts to the lowest score in this table. Scores below 85 fail; scores from 85 to 100 progress from orange to green. Hover over or select a score to see its question.</p>${rankingText}<div class="ter-heatmap-scroll" role="region" aria-label="${faculty?'Faculty':department?'Department':'College'} comparison table, scroll horizontally for all questions" tabindex="0"><table class="ter-heatmap"><caption class="ter-sr-only">${faculty?'Faculty scores':`Average question scores by ${scopeLabel}`}</caption><thead><tr>${sortHeader(scope,'name',faculty?'Faculty':department?'Department':'College / Institute')}${data.questions.map((q,i)=>sortHeader(scope,'q'+i,'Q'+Number(q.question_number),'Question '+Number(q.question_number)+': '+q.question_text)).join('')}${sortHeader(scope,'overall','Overall')}</tr></thead><tbody>${rows.map((row,rowIndex)=>`<tr><th scope="row">${faculty||department?affiliationName(row.unit.name,row.unit.college,faculty?row.unit.department:row.unit.name,scope):coloredName(row.unit.name,row.unit.name)}${faculty?facultyPeriodLabel(row.unit.periodId):''} ${faculty?'':`<small>(${row.unit.n})</small>`}${highlightQuestions[scope]&&row.allEqual?'<small class="ter-faculty-affiliation">All questions equal</small>':''}</th>${row.values.map((value,i)=>cell(value,i,row,rowIndex)).join('')}</tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total Average <small>(${aggregateRecords.length} faculty)</small></th>${totalRow.values.map((value,i)=>cell(value,i,totalRow,rows.length)).join('')}</tr></tfoot></table></div>`;
    if(faculty)applyFacultyQuestionVisibility(target);
    const body=target.querySelector('.ter-heatmap');
    const buttonAt=element=>element?.closest('td')?.querySelector('.ter-question-cell');
    const show=button=>{const question=button&&data.questions[Number(button.dataset.question)];if(question)showQuestionTip(button,question);};
    body.addEventListener('click',event=>{
      const sortButton=event.target.closest('thead th.ter-sort-heading')?.querySelector('[data-sort-key]');
      if(!sortButton)return;
      const key=sortButton.dataset.sortKey,scroll=target.querySelector('.ter-heatmap-scroll').scrollLeft;
      nextSort(scope,key);
      if(faculty) {
        page=1;
        renderResults();
        const updated=root.querySelector('.ter-faculty-heatmap');
        if(updated?.querySelector('.ter-heatmap-scroll')){updated.querySelector('.ter-heatmap-scroll').scrollLeft=scroll;updated.querySelector('[data-sort-key="'+key+'"]')?.focus({preventScroll:true});}
      } else {
        renderHeatmap(target,records,scope,aggregateRecords);
        target.querySelector('.ter-heatmap-scroll').scrollLeft=scroll;
        target.querySelector('[data-sort-key="'+key+'"]')?.focus({preventScroll:true});
      }
    });
    body.addEventListener('pointerover',event=>{if(event.pointerType==='mouse'){const button=buttonAt(event.target);if(button&&button!==questionTipOwner)show(button);}});
    body.addEventListener('pointerout',event=>{const button=buttonAt(event.target);if(button&&button===questionTipOwner&&!button.closest('td').contains(event.relatedTarget)&&!button.matches(':focus-visible'))hideQuestionTip();});
    body.addEventListener('focusin',event=>{if(event.target.matches('.ter-question-cell'))show(event.target);});
    body.addEventListener('focusout',event=>{if(event.target===questionTipOwner)hideQuestionTip();});
    body.addEventListener('click',event=>{const button=buttonAt(event.target);if(button){button.focus({preventScroll:true});show(button);}});
    target.querySelector('.ter-highlight-questions').onchange=e=>{const scroll=target.querySelector('.ter-heatmap-scroll').scrollLeft;highlightQuestions[scope]=e.target.checked;renderHeatmap(target,records,scope,aggregateRecords);target.querySelector('.ter-heatmap-scroll').scrollLeft=scroll;target.querySelector('.ter-highlight-questions').focus();};
  }
  function applyFacultyQuestionVisibility(target) {
    if(!visibleQuestions)return;
    target.querySelectorAll('[data-question-col]').forEach(cell=>{cell.hidden=!visibleQuestions.has(Number(cell.dataset.questionCol));});
  }
  function facultySummaryTable(records, matchingRecords) {
    const periodLabels=new Map(data.periods.map(period=>[String(period.id),`${period.semester} · SY ${period.school_year}`]));
    return `<div class="ter-table-wrap ter-faculty-summary" role="region" aria-label="Faculty records" tabindex="0"><table>
      <thead><tr>${sortHeader('faculty','name','Faculty')}${sortHeader('faculty','college','College / Institute')}${sortHeader('faculty','department','Department')}${sortHeader('faculty','period','Reporting Period')}${sortHeader('faculty','overall','Average / 100')}</tr></thead>
      <tbody>${records.map(record=>`<tr>
        <th scope="row"><button type="button" class="ter-person-link" data-faculty-detail="${Number(record.id)}">${esc(record.last_name+', '+record.first_name)}</button></th>
        <td>${coloredName(record.college,record.college)}</td><td>${coloredName(record.department,record.college)}</td>
        <td>${esc(periodLabels.get(String(record.period_id)) || 'Unknown period')}</td><td class="ter-faculty-average">${fmt(score(record))}</td>
      </tr>`).join('')||'<tr><td colspan="5">No faculty records match these filters.</td></tr>'}</tbody>
      <tfoot><tr><th scope="row">Total Average <small>(${matchingRecords.length} faculty)</small></th><td></td><td></td><td></td><td class="ter-faculty-average">${matchingRecords.length?fmt(avg(matchingRecords.map(score))):'—'}</td></tr></tfoot>
      </table></div>`;
  }
  function renderFacultyExplorer(records) {
    const area=root.querySelector('#ter-records');
    if(!visibleQuestions)visibleQuestions=new Set(data.questions.map((q,i)=>i));
    const totalPages=Math.max(1,Math.ceil(records.length/facultyPageSize));
    page=Math.min(page,totalPages);
    const offset=(page-1)*facultyPageSize,visibleRecords=records.slice(offset,offset+facultyPageSize);
    area.innerHTML=`<div class="ter-faculty-toolbar"><fieldset class="ter-view-switch"><legend>Faculty Table View</legend><label><input type="radio" name="ter-faculty-view" value="summary" ${facultyMode==='summary'?'checked':''}> Summary</label><label><input type="radio" name="ter-faculty-view" value="questions" ${facultyMode==='questions'?'checked':''}> Compare by Question</label></fieldset></div><p class="small muted">Showing ${records.length?offset+1:0}–${Math.min(offset+facultyPageSize,records.length)} of ${records.length} matching faculty.</p>${facultyMode==='questions'?`<details class="ter-question-picker"><summary>Choose Questions <span>(${visibleQuestions.size} of ${data.questions.length} shown)</span></summary><div class="ter-question-picker-actions"><button type="button" data-question-preset="all">Show all</button><button type="button" data-question-preset="none">Clear all</button></div><div class="ter-question-picker-grid">${data.questions.map((q,i)=>`<label><input type="checkbox" data-question-toggle="${i}" ${visibleQuestions.has(i)?'checked':''}> Q${Number(q.question_number)}<span class="ter-sr-only">: ${esc(q.question_text)}</span></label>`).join('')}</div></details><div id="ter-faculty-question-view" class="ter-faculty-heatmap"></div>`:facultySummaryTable(visibleRecords,records)}`;
    if(facultyMode==='questions')renderHeatmap(area.querySelector('#ter-faculty-question-view'),visibleRecords,'faculty',records);
    area.insertAdjacentHTML('beforeend',`<div class="ter-pagination"><label>Rows per page <select data-faculty-size aria-label="Faculty rows per page">${[10,25,50,100].map(n=>`<option value="${n}" ${n===facultyPageSize?'selected':''}>${n}</option>`).join('')}</select></label><div><button type="button" data-faculty-nav="prev" aria-label="Previous page" ${page===1?'disabled':''}>&lt;</button><span>Page ${page} of ${totalPages}</span><button type="button" data-faculty-nav="next" aria-label="Next page" ${page===totalPages?'disabled':''}>&gt;</button></div></div>`);
    area.onchange=event=>{
      const input=event.target;
      if(input.matches('[data-faculty-size]')){facultyPageSize=Number(input.value);page=1;renderResults();return;}
      if(input.matches('[name="ter-faculty-view"]')){
        facultyMode=input.value;
        if(facultyMode==='questions' && questionSort.faculty.key==='period') questionSort.faculty={key:'overall',direction:'desc'};
        if(facultyMode==='questions')root.querySelectorAll('details[data-ter-question-section][open]').forEach(other=>{other.open=false;});
        renderResults();root.querySelector('[name="ter-faculty-view"]:checked')?.focus({preventScroll:true});return;
      }
      if(input.matches('[data-question-toggle]')){
        const index=Number(input.dataset.questionToggle);if(input.checked)visibleQuestions.add(index);else visibleQuestions.delete(index);
        applyFacultyQuestionVisibility(area.querySelector('.ter-faculty-heatmap'));
        area.querySelector('.ter-question-picker summary span').textContent='('+visibleQuestions.size+' of '+data.questions.length+' shown)';
      }
    };
    area.onclick=event=>{
      const detail=event.target.closest('[data-faculty-detail]');if(detail){openFacultyDetail(detail.dataset.facultyDetail);return;}
      const nav=event.target.closest('[data-faculty-nav]');if(nav){page+=nav.dataset.facultyNav==='next'?1:-1;renderResults();root.querySelector('#ter-records')?.scrollIntoView({block:'start'});return;}
      const preset=event.target.closest('[data-question-preset]');
      if(preset){visibleQuestions=preset.dataset.questionPreset==='all'?new Set(data.questions.map((q,i)=>i)):new Set();area.querySelectorAll('[data-question-toggle]').forEach(input=>{input.checked=visibleQuestions.has(Number(input.dataset.questionToggle));});applyFacultyQuestionVisibility(area.querySelector('.ter-faculty-heatmap'));area.querySelector('.ter-question-picker summary span').textContent='('+visibleQuestions.size+' of '+data.questions.length+' shown)';}
    };
  }
  function renderResults() {
    if (!isManage) O.writeFilters({ period: filters.period, college: filters.college, department: filters.department });
    if(affiliationTipOwner)hideAffiliationTip();
    trendObservers.forEach(observer=>observer.disconnect());trendObservers=[];
    const records = filtered();
    if(!isManage) {
      const periodOrder=questionSort.faculty.key==='period'?new Map(orderedPeriods().map((period,index)=>[String(period.id),index])):null;
      records.sort((a,b)=>compareFaculty(a,b,periodOrder));
    }
    const colleges = unique(records.map(r=>r.college)), departments = unique(records.map(r=>r.college+'\u0000'+r.department));
    const period = data.periods.find(p=>Number(p.id)===Number(filters.period));
    const context=root.querySelector('#ter-applied-context');
    if (context) context.innerHTML = OMEUI.context(`${records.length} faculty record${records.length === 1 ? '' : 's'}`, [filters.period === 'all' ? 'All reporting periods' : period ? `${period.semester} · SY ${period.school_year}` : 'No reporting period', filters.college || 'All colleges / institutes', filters.department, terPage !== 'performance' && filters.search ? `Faculty “${filters.search}”` : '']);
    if (!isManage && terPage==='summary') {
      const all=filters.period==='all';
      const facultyCount=all?new Set(records.map(r=>JSON.stringify([r.first_name,r.last_name].map(name=>String(name||'').trim().replace(/\s+/g,' ').toLocaleLowerCase())))).size:records.length;
      root.querySelector('#ter-summary').innerHTML = `<div><span>${all?'Faculty members':'Faculty records'}</span><strong>${facultyCount}</strong></div><div><span>Average rating</span><strong>${records.length?fmt(avg(records.map(score))):'—'}</strong><small>${all?'out of 100 · per record':'out of 100'}</small></div><div><span>Colleges / institutes</span><strong>${colleges.length}</strong></div><div><span>Departments</span><strong>${departments.length}</strong></div>`;
    }
    if(!isManage){
      const all=filters.period==='all';
      root.querySelectorAll('.ter-chart-card:not(#ter-trends)').forEach(el=>el.hidden=all);
      const report=root.querySelector('#ter-generate-report');if(report)report.hidden=false;
      const trends=root.querySelector('#ter-trends');trends.hidden=!all;
      if(all){
        root.querySelector('#ter-period-caption').textContent='All Reporting Periods';
        renderTrends(records);
        if(terPage!=='faculty')return;
      }
    }
    if (!isManage && terPage==='summary') {
      renderGraph(root.querySelector('#ter-summary-chart'),groups(records,'college'),'college');
      renderGraph(root.querySelector('#ter-summary-departments'),departmentGroups(records).slice(0,5),'department');
      const questions=records.length?data.questions.map((q,i)=>({number:Number(q.question_number),text:q.question_text,value:avg(records.map(r=>Number(r.scores[i])))})):[];
      const high=[...questions].sort((a,b)=>b.value-a.value||a.number-b.number).slice(0,3),low=[...questions].sort((a,b)=>a.value-b.value||a.number-b.number).slice(0,3);
      const questionList=items=>items.length?`<ol class="ter-summary-question-list">${items.map(q=>`<li><span><b>Q${q.number}</b> · ${esc(q.text)}</span><strong>${fmt(q.value)}</strong></li>`).join('')}</ol>`:'<p class="muted">No faculty records match these filters.</p>';
      root.querySelector('#ter-summary-high').innerHTML=questionList(high);
      root.querySelector('#ter-summary-low').innerHTML=questionList(low);
    }
    if (!isManage && terPage==='performance') {
      root.querySelector('#ter-chart-title').textContent = 'Performance by College / Institute';
      renderGraph(root.querySelector('#ter-chart'),groups(records,'college'),'college');
      renderGraph(root.querySelector('#ter-department-chart'),departmentGroups(records),'department');
      renderHeatmap(root.querySelector('#ter-question-chart'),records,'college');
      renderHeatmap(root.querySelector('#ter-department-question-chart'),records,'department');
    }
    if(!isManage && terPage==='faculty') {
      renderFacultyExplorer(records);
    } else if(isManage) {
    const totalPages = Math.max(1,Math.ceil(records.length/10)); page = Math.min(page,totalPages);
    const offset=(page-1)*10;
    facultyDetailsOpen=root.querySelector('#ter-faculty-questions')?.open ?? facultyDetailsOpen;
    const allPeriods=filters.period==='all',periodNames=new Map(data.periods.map(p=>[String(p.id),p.semester+' · SY '+p.school_year]));
    root.querySelector('#ter-records').innerHTML = records.length ? `<div class="ter-table-wrap" role="region" aria-label="Faculty records, scroll horizontally for all columns" tabindex="0"><table><thead><tr><th scope="col">Faculty</th><th scope="col">College / Institute</th><th scope="col">Department</th>${allPeriods?'<th scope="col">Reporting Period</th>':''}<th scope="col">Average / 100</th><th scope="col">Actions</th></tr></thead><tbody>${records.slice(offset,offset+10).map(r=>`<tr><th scope="row">${coloredName(r.last_name+', '+r.first_name,r.college)}</th><td>${coloredName(r.college,r.college)}</td><td>${coloredName(r.department,r.college)}</td>${allPeriods?`<td>${esc(periodNames.get(String(r.period_id))||'Unknown period')}</td>`:''}<td>${fmt(score(r))}</td><td><div class="ter-actions"><button type="button" data-edit="${Number(r.id)}">Edit</button><button type="button" data-delete="${Number(r.id)}">Delete</button></div></td></tr>`).join('')}</tbody></table></div><div class="ter-pagination"><span>Showing ${offset+1}–${Math.min(offset+10,records.length)} of ${records.length}</span><div><button type="button" data-page="prev" aria-label="Previous page" ${page===1?'disabled':''}>&lt;</button><span>Page ${page} of ${totalPages}</span><button type="button" data-page="next" aria-label="Next page" ${page===totalPages?'disabled':''}>&gt;</button></div></div>` : '<p class="muted">No faculty records match these filters.</p>';
    root.querySelector('#ter-edit-period').disabled=!period;
    root.querySelector('#ter-delete-period').disabled=!period;
    }
    root.querySelector('#ter-period-caption').textContent = filters.period==='all'?'All Reporting Periods':period ? period.semester+' · SY '+period.school_year : 'Select a reporting period';
  }
  function setDepartments() {
    const college=root.querySelector('#ter-college').value;
    const values=unique(data.records.filter(r=>matchesPeriod(r,root.querySelector('#ter-period').value) && (!college||r.college===college)).map(r=>r.department));
    root.querySelector('#ter-department').innerHTML=options(values,'','All departments');
  }
  function setColleges() {
    const period=root.querySelector('#ter-period').value;
    root.querySelector('#ter-college').innerHTML=options(unique(data.records.filter(r=>matchesPeriod(r,period)).map(r=>r.college)),'','All colleges / institutes'); setDepartments();
  }
  function editRecord(record) {
    const dialog=root.querySelector('#ter-edit');
    dialog.querySelector('#ter-edit-title').textContent=record?'Edit Faculty Record':'Add Faculty Record';
    dialog.querySelector('#ter-edit-fields').innerHTML=`<div class="ter-form-grid"><label class="ter-period-field">Reporting period<select name="period_id" required>${!record&&filters.period==='all'?'<option value="" selected disabled>Select reporting period</option>':''}${data.periods.map(p=>`<option value="${Number(p.id)}" ${Number(p.id)===Number(record?.period_id||filters.period)?'selected':''}>${esc(p.semester)} · SY ${esc(p.school_year)}</option>`).join('')}</select></label><label>First name<input name="first_name" maxlength="150" required value="${esc(record?.first_name||'')}"></label><label>Last name<input name="last_name" maxlength="150" required value="${esc(record?.last_name||'')}"></label><label>College / institute<input name="college" list="ter-colleges" maxlength="180" required value="${esc(record?.college||'')}"></label><label>Department<input name="department" list="ter-departments" maxlength="180" required value="${esc(record?.department||'')}"></label></div><datalist id="ter-colleges">${unique([...(data.directory?.colleges || []).map(c=>c.name), ...data.records.map(r=>r.college)]).map(v=>`<option value="${esc(v)}">`).join('')}</datalist><datalist id="ter-departments">${unique([...(data.directory?.departments || []).map(department=>department.name), ...data.records.map(r=>r.department)]).map(v=>`<option value="${esc(v)}">`).join('')}</datalist><h3>Question Scores</h3><p class="small muted">Enter the score out of 100 for each question.</p><div class="ter-score-grid">${data.questions.map((q,i)=>`<label><span>Q${Number(q.question_number)} · ${esc(q.question_text)}</span><input type="number" name="score${i}" min="0" max="100" step="0.01" required value="${record?esc(record.scores[i]):''}"></label>`).join('')}</div>`;
    const collegeInput=dialog.querySelector('[name="college"]'), departmentOptions=dialog.querySelector('#ter-departments');
    function updateDepartmentSuggestions() {
      const chosen=(data.directory?.colleges || []).find(c=>String(c.name).toLocaleLowerCase()===collegeInput.value.trim().toLocaleLowerCase());
      const fromDirectory=(data.directory?.departments || []).filter(d=>chosen && String(d.college_id)===String(chosen.id)).map(d=>d.name);
      const historical=data.records.filter(r=>r.college.toLocaleLowerCase()===collegeInput.value.trim().toLocaleLowerCase()).map(r=>r.department);
      departmentOptions.innerHTML=unique([...fromDirectory,...historical]).map(v=>`<option value="${esc(v)}">`).join('');
    }
    collegeInput.addEventListener('input', updateDepartmentSuggestions);
    updateDepartmentSuggestions();
    if(record){
      dialog._originalValues={first_name:record.first_name,last_name:record.last_name,college:record.college,department:record.department};
      const heading=dialog.querySelector('#ter-edit-fields h3');
      heading.insertAdjacentHTML('beforebegin','<fieldset class="record-scope" hidden><legend>Apply Affiliation Changes To</legend><label><input type="radio" name="update_scope" value="record" checked><span>Only this record</span></label><label><input type="radio" name="update_scope" value="faculty"><span>This faculty member’s matching records</span></label><label><input type="radio" name="update_scope" value="matching"><span>All faculty records with matching affiliations</span></label><p class="record-scope-description" aria-live="polite"></p></fieldset>');
      const block=dialog.querySelector('.record-scope'),description=block.querySelector('.record-scope-description');
      const updateScope=(reset=false)=>{const changed=[['college','College / institute'],['department','Department']].filter(([name])=>dialog.querySelector('[name="'+name+'"]').value.trim()!==record[name]);block.hidden=!changed.length;if(reset)block.querySelector('[value="record"]').checked=true;const scope=block.querySelector('[name="update_scope"]:checked').value;if(!changed.length){description.textContent='';return;}if(scope==='record'){description.textContent='Only this record will change. Other reporting periods will stay the same.';return;}const sameFaculty=r=>r.first_name===record.first_name&&r.last_name===record.last_name;const counts=changed.map(([name,label])=>label+': '+data.records.filter(r=>Number(r.id)!==Number(record.id)&&r[name]===record[name]&&(scope!=='faculty'||sameFaculty(r))).length).join('; ');description.textContent=(scope==='faculty'?'Updates records with the exact name '+record.first_name+' '+record.last_name+' and exact previous affiliation, across reporting periods. Check for people with identical names. ':'Updates exact previous affiliation values across all faculty and reporting periods. ')+'Other matching records — '+counts+'. Counts may change before saving. Names and scores change only on this record.';};
      ['college','department'].forEach(name=>dialog.querySelector('[name="'+name+'"]').addEventListener('input',()=>updateScope(true)));
      block.querySelectorAll('[name="update_scope"]').forEach(input=>input.addEventListener('change',()=>updateScope()));
    } else dialog._originalValues=null;
    dialog.dataset.id=record?record.id:'0'; dialog.querySelector('.ter-error').textContent=''; dialog.showModal();
  }
  async function reload() { data=await request('data'); }
  async function save(form, action, body, dialog) {
    if(action==='save-record'&&body.id&&body.update_scope!=='record'){
      const original=data.records.find(r=>Number(r.id)===Number(body.id));
      if(original){
        const affected=data.records.filter(r=>Number(r.id)!==Number(body.id)&&(body.update_scope!=='faculty'||(r.first_name===original.first_name&&r.last_name===original.last_name))&&((body.college!==original.college&&r.college===original.college)||(body.department!==original.department&&r.department===original.department)));
        if(affected.length){const periods=new Map(data.periods.map(p=>[Number(p.id),p.semester+' · SY '+p.school_year]));const sample=affected.slice(0,5).map(r=>'• '+r.last_name+', '+r.first_name+' — '+(periods.get(Number(r.period_id))||'Unknown period')).join('\n');if(!await omeConfirm({title:'Update Matching Affiliations?',message:'This change may update '+affected.length+' other records, in addition to this one. Counts reflect the data currently loaded and may change before saving.\n\nExamples:\n'+sample+(affected.length>5?'\n…':''),action:'Update affiliations'}))return;}
      }
    }
    const button=form.querySelector('[type="submit"]'), error=form.querySelector('.ter-error'); button.disabled=true; error.textContent='';
    try { const original=action==='save-record'&&body.id?data.records.find(r=>Number(r.id)===Number(body.id)):null;const result=await request(action,body); await reload(); if(original&&body.update_scope==='matching'){if(filters.college===original.college)filters.college=body.college;if(filters.department===original.department)filters.department=body.department;}if (action==='save-period') { filters.period=String(data.periods.find(p=>p.school_year===body.school_year&&p.semester===body.semester).id); filters.college=''; filters.department=''; filters.search=''; } dialog.close(); draw(); root.querySelector('.ter-feedback').textContent=(result.college_updated||result.department_updated)?(body.update_scope==='faculty'?'Saved. Matching affiliations for this faculty name were updated across records.':'Saved. Matching affiliations were updated across faculty records.'):'Saved successfully.'; }
    catch(e) { error.textContent=e.message; } finally { button.disabled=false; }
  }
  function draw() {
    root.innerHTML=`<div class="section-head"><div><span class="ter-eyebrow">Office of Monitoring and Evaluation · Teaching</span><h2>Teaching Efficiency Rating</h2><p>Student evaluation of faculty teaching performance</p></div><div class="ter-header-actions"><button class="btn" id="ter-add" ${!data.periods.length?'disabled':''}>+ Faculty record</button></div></div><p class="ter-feedback" role="status"></p><form class="ome-filter-panel" id="ter-filter"><label>Reporting period<select id="ter-period" required>${data.periods.map(p=>`<option value="${Number(p.id)}" ${Number(p.id)===Number(filters.period)?'selected':''}>${esc(p.semester)} · SY ${esc(p.school_year)}</option>`).join('')}</select></label><label>College / Institute<select id="ter-college">${options(unique(data.records.filter(r=>Number(r.period_id)===Number(filters.period)).map(r=>r.college)),filters.college,'All colleges / institutes')}</select></label><label>Department<select id="ter-department">${options(unique(data.records.filter(r=>Number(r.period_id)===Number(filters.period)&&(!filters.college||r.college===filters.college)).map(r=>r.department)),filters.department,'All departments')}</select></label><label>Faculty name<input id="ter-search" value="${esc(filters.search)}" placeholder="Search faculty"></label><button class="btn" type="submit">Apply filters</button></form><p class="ter-period" id="ter-period-caption"></p><div class="ter-summary" id="ter-summary"></div><section class="card ter-chart-card"><h3 id="ter-chart-title"></h3><p class="small muted">Average score out of 100 · Faculty count in parentheses</p><div id="ter-chart"></div></section><details class="card ter-chart-card"><summary>Performance by Question</summary><p class="small muted">Mean of faculty scores for each question, out of 100.</p><div id="ter-question-chart"></div></details><section class="card ter-record-card"><h3>Faculty Records</h3><p class="small muted">Averages give equal weight to each of the 20 question scores. College and department averages give equal weight to each faculty member.</p><p class="ter-scroll-hint">Scroll sideways to view all columns.</p><div id="ter-records"></div></section><dialog class="ter-dialog" id="ter-edit"><form id="ter-edit-form" data-editor-form><div class="ter-dialog-head"><h2 id="ter-edit-title"></h2><button type="button" data-close aria-label="Close">×</button></div><div id="ter-edit-fields"></div><p class="ter-error" role="alert"></p><div class="ter-dialog-actions"><button type="button" data-close>Cancel</button><button class="btn" type="submit">Save faculty record</button></div></form></dialog><dialog class="ter-dialog ter-period-dialog" id="ter-new-period"><form id="ter-period-form" data-editor-form><div class="ter-dialog-head"><h2>Add Reporting Period</h2><button type="button" data-close aria-label="Close">×</button></div><label>School year<input name="school_year" placeholder="2025-2026" pattern="[0-9]{4}-[0-9]{4}" required></label><label>Semester<input name="semester" placeholder="e.g. First Semester" maxlength="40" required></label><p class="ter-error" role="alert"></p><div class="ter-dialog-actions"><button type="button" data-close>Cancel</button><button class="btn" type="submit">Add period</button></div></form></dialog>`;
    const subnav=document.createElement('nav');subnav.className='ter-section-nav';subnav.setAttribute('aria-label','Teaching Efficiency Rating pages');subnav.innerHTML=[['summary','#/ter','Summary Dashboard'],['performance','#/ter-performance','College and Department'],['faculty','#/ter-faculty','Faculty Records'],['manage','#/ter-manage','Manage Data']].filter(([key])=>key!=='manage'||O.Store.user?.role!=='viewer').map(([key,href,label])=>'<a href="'+href+'"'+(terPage===key?' aria-current="page"':'')+'>'+label+'</a>').join('');root.querySelector('.section-head').after(subnav);
    const filterForm=root.querySelector('#ter-filter');
    filterForm.insertAdjacentHTML('beforeend','<button type="button" class="btn ghost" id="ter-reset">Clear filters</button>');
    filterForm.insertAdjacentHTML('afterend','<div id="ter-applied-context"></div>');
    if (isManage) {
      root.querySelector('.section-head h2').textContent='Manage Teaching Efficiency Data';
      root.querySelector('.section-head p').textContent='Manage faculty records, reporting periods, and PDF imports.';
      const backup=document.createElement('button');backup.type='button';backup.className='btn';backup.textContent='Export Teaching Efficiency Rating Backup';backup.onclick=()=>{const snapshot={format:'ome-ter-backup-v1',exported_at:new Date().toISOString(),periods:data.periods,questions:data.questions,records:data.records};const link=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));link.href=url;link.download='OME-Teaching-Efficiency-Rating-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);};root.querySelector('.ter-header-actions').append(backup);
      root.querySelector('#ter-summary').remove();root.querySelectorAll('.ter-chart-card').forEach(el=>el.remove());
      const caption=root.querySelector('#ter-period-caption'), periodLine=document.createElement('div');
      periodLine.className='ter-period-line';caption.before(periodLine);periodLine.append(caption);
      const periodButtons=document.createElement('details'); periodButtons.className='ter-period-actions';
      periodButtons.innerHTML=`<summary aria-label="Reporting period options" title="Reporting period options">⋯</summary><div class="ter-period-menu"><button type="button" id="ter-add-period">Add period</button><button type="button" id="ter-edit-period" ${!data.periods.length?'disabled':''}>Edit period</button><button type="button" id="ter-delete-period" ${!data.periods.length?'disabled':''}>Delete period</button></div>`;
      periodLine.append(periodButtons);
      periodButtons.addEventListener('keydown',e=>{if(e.key==='Escape'&&periodButtons.open){periodButtons.open=false;periodButtons.querySelector('summary').focus();e.stopPropagation();}});
      if (data.questions.length !== 20) {
        root.querySelector('#ter-add').disabled=true;
        root.querySelector('.ter-feedback').textContent='The 20 question definitions are missing. Import the Teaching Efficiency Rating seed before adding records.';
      }
    } else {
      root.querySelector('.ter-header-actions').remove();
      root.querySelector('#ter-edit').remove();root.querySelector('#ter-new-period').remove();
      const departmentSection=document.createElement('section');
      departmentSection.className='card ter-chart-card';
      departmentSection.innerHTML='<h3>Performance by Department</h3><p class="small muted">Average score out of 100 · Faculty count in parentheses</p><div id="ter-department-chart"></div>';
      const collegeQuestions=root.querySelector('#ter-question-chart').closest('details');
      exclusiveQuestionSection(collegeQuestions,'college');
      collegeQuestions.querySelector('summary').textContent='Performance by Question — Colleges';
      collegeQuestions.after(departmentSection);
      const departmentQuestions=document.createElement('details');
      departmentQuestions.className='card ter-chart-card';
      exclusiveQuestionSection(departmentQuestions,'department');
      departmentQuestions.innerHTML='<summary>Performance by Question — Departments</summary><p class="small muted">Mean of faculty scores for each question, out of 100.</p><div id="ter-department-question-chart"></div>';
      departmentSection.after(departmentQuestions);
      if(terPage==='summary') {
        root.querySelector('.section-head h2').textContent='Teaching Efficiency Rating Summary Dashboard';
        root.querySelector('.section-head p').textContent='Explore teaching efficiency results for the selected reporting period.';
        root.querySelectorAll('.ter-chart-card,.ter-record-card').forEach(el=>el.remove());
        root.querySelector('#ter-summary').insertAdjacentHTML('afterend','<div class="ter-summary-links"><button type="button" class="btn" id="ter-generate-report">Generate Summary Report</button></div><section class="card ter-chart-card"><h3>College Performance</h3><p class="small muted">Average score out of 100 · Faculty count in parentheses</p><div id="ter-summary-chart"></div></section><section class="card ter-chart-card"><h3>Top Departments</h3><p class="small muted">Up to five departments with the highest average scores · Faculty count in parentheses</p><div id="ter-summary-departments"></div></section><section class="card ter-chart-card"><h3>Question Score Summary</h3><p class="small muted">Average scores give equal weight to each matching faculty member.</p><div class="ter-summary-question-grid"><div><h4>Highest Averages</h4><div id="ter-summary-high"></div></div><div><h4>Lowest Averages</h4><div id="ter-summary-low"></div></div></div></section>');
        root.querySelector('#ter-generate-report').onclick=()=>window.TERReport.open(root,data,{...filters},filtered());
      } else if(terPage==='performance') {
        root.querySelector('.section-head h2').textContent='College and Department Performance';
        root.querySelector('.section-head p').textContent='Compare teaching efficiency ratings across colleges and departments.';
        root.querySelector('#ter-search').closest('label').remove();
        root.querySelector('#ter-summary').remove();
        root.querySelector('.ter-record-card').remove();
      } else {
        root.querySelector('.section-head h2').textContent='Faculty Records';
        root.querySelector('.section-head p').textContent='Explore faculty ratings and compare question scores.';
        root.querySelector('#ter-summary').remove();
        root.querySelectorAll('.ter-chart-card').forEach(el=>el.remove());
      }
    }
    {
      const select=root.querySelector('#ter-period');
      select.insertAdjacentHTML('afterbegin','<option value="all">All reporting periods</option>');
      select.value=filters.period;
      if(filters.period==='all'){setColleges();root.querySelector('#ter-college').value=filters.college;setDepartments();root.querySelector('#ter-department').value=filters.department;}
    }
    const filterLabel = id => filterForm.querySelector('#' + id)?.closest('label');
    const primary = document.createElement('div');
    primary.className = 'ome-filter-fields';
    filterForm.prepend(primary);
    primary.append(filterLabel('ter-period'), filterLabel('ter-college'), filterLabel('ter-department'));
    const facultySearch = filterLabel('ter-search');
    if (facultySearch && terPage === 'summary') {
      primary.insertAdjacentHTML('afterend', OMEUI.moreFilters('', Boolean(filters.search)));
      filterForm.querySelector('.ome-more-filters .ome-filter-fields').append(facultySearch);
    } else if (facultySearch) {
      primary.append(facultySearch);
    }
    const actions = document.createElement('div');
    actions.className = 'ome-filter-actions';
    actions.append(...filterForm.querySelectorAll('button'));
    filterForm.append(actions);
    if(!isManage){
      const trend=document.createElement('section');trend.id='ter-trends';trend.className='card ter-chart-card';trend.hidden=true;(terPage==='summary'?root.querySelector('.ter-summary-links'):root.querySelector('#ter-period-caption')).after(trend);
    }
    const methodNote=root.querySelector('.ter-record-card > p');
    if(methodNote)methodNote.textContent+=' Results may differ by 0.01 from the published report because the source scores are rounded.';
    renderResults();
    root.querySelector('#ter-period').onchange=setColleges; root.querySelector('#ter-college').onchange=setDepartments;
    root.querySelector('#ter-filter').onsubmit=e=>{e.preventDefault();filters={period:root.querySelector('#ter-period').value,college:root.querySelector('#ter-college').value,department:root.querySelector('#ter-department').value,search:root.querySelector('#ter-search')?.value.trim() ?? filters.search};page=1;graphPage.college=graphPage.department=1;renderResults();};
    root.querySelector('#ter-reset').onclick=()=>{filters={period:'all',college:'',department:'',search:''};root.querySelector('#ter-period').value='all';setColleges();const search=root.querySelector('#ter-search');if(search)search.value='';page=1;graphPage.college=graphPage.department=1;renderResults();};
    if (!isManage) {
      root.onclick=e=>{const sort=e.target.closest('#ter-records .ter-table-wrap thead th.ter-sort-heading')?.querySelector('[data-sort-key]');if(sort){const key=sort.dataset.sortKey;nextSort('faculty',key);page=1;renderResults();root.querySelector('#ter-records .ter-table-wrap [data-sort-key="'+key+'"]')?.focus({preventScroll:true});return;}const nav=e.target.closest('[data-page]');if(nav){page+=nav.dataset.page==='next'?1:-1;renderResults();}};
      return;
    }
    root.querySelector('#ter-add').onclick=()=>editRecord(null);
    const periodDialog=root.querySelector('#ter-new-period'), periodForm=root.querySelector('#ter-period-form');
    function openPeriod(period) { root.querySelector('.ter-period-actions').open=false; periodForm.reset(); periodForm.dataset.id=period?.id||'0'; periodForm.querySelector('h2').textContent=period?'Edit Reporting Period':'Add Reporting Period'; periodForm.querySelector('[type="submit"]').textContent=period?'Save period':'Add period'; periodForm.querySelector('.ter-error').textContent=''; if(period){periodForm.elements.school_year.value=period.school_year;periodForm.elements.semester.value=period.semester;} periodDialog.showModal(); }
    root.querySelector('#ter-add-period').onclick=()=>openPeriod(null);
    root.querySelector('#ter-edit-period').onclick=()=>{const period=data.periods.find(p=>Number(p.id)===Number(filters.period));if(period)openPeriod(period);};
    root.querySelector('#ter-delete-period').onclick=async()=>{root.querySelector('.ter-period-actions').open=false;const period=data.periods.find(p=>Number(p.id)===Number(filters.period));if(!period)return;const count=data.records.filter(r=>Number(r.period_id)===Number(period.id)).length;if(!await omeConfirm({title:'Delete Reporting Period?',message:`Delete ${period.semester} · SY ${period.school_year} and all ${count} faculty records in this period? This cannot be undone.`,action:'Delete period',destructive:true}))return;try{await request('delete-period',{id:Number(period.id)});await reload();filters={period:String(data.periods[0]?.id||''),college:'',department:'',search:''};page=1;draw();root.querySelector('.ter-feedback').textContent='Reporting period and its records deleted.';}catch(e){alert(e.message);}};
    root.querySelector('#ter-edit-form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.currentTarget),dialog=root.querySelector('#ter-edit');save(e.currentTarget,'save-record',{id:Number(dialog.dataset.id),period_id:Number(f.get('period_id')),first_name:f.get('first_name'),last_name:f.get('last_name'),college:f.get('college'),department:f.get('department'),scores:data.questions.map((q,i)=>Number(f.get('score'+i))),update_scope:f.get('update_scope')||'record',original_values:dialog._originalValues},dialog);};
    periodForm.onsubmit=e=>{e.preventDefault();const f=new FormData(e.currentTarget);save(e.currentTarget,'save-period',{id:Number(periodForm.dataset.id),school_year:f.get('school_year'),semester:f.get('semester')},periodDialog);};
    root.onclick=async e=>{if(!e.target.closest('.ter-period-actions'))root.querySelector('.ter-period-actions').open=false;const close=e.target.closest('[data-close]');if(close){close.closest('dialog').close();return;}const edit=e.target.closest('[data-edit]');if(edit){editRecord(data.records.find(r=>Number(r.id)===Number(edit.dataset.edit)));return;}const del=e.target.closest('[data-delete]');if(del){const row=data.records.find(r=>Number(r.id)===Number(del.dataset.delete));if(!await omeConfirm({title:'Delete Faculty Record?',message:`Delete the record for ${row.first_name} ${row.last_name}? This cannot be undone.`,action:'Delete record',destructive:true}))return;del.disabled=true;try{await request('delete-record',{id:Number(row.id)});await reload();renderResults();root.querySelector('.ter-feedback').textContent='Record deleted.';}catch(err){alert(err.message);del.disabled=false;}return;}const nav=e.target.closest('[data-page]');if(nav){page+=nav.dataset.page==='next'?1:-1;renderResults();}};
    if (window.TerPdfImport) window.TerPdfImport.mount(root,{data,period:filters.period,request,onSaved:async(period,message)=>{await reload();filters={period:String(period),college:'',department:'',search:''};page=1;draw();root.querySelector('.ter-feedback').textContent=message;}});
  }
  let loadToken=0;
  async function open(view, pageName) {
    const token=++loadToken, route=pageName==='summary'?'#/ter':'#/ter-'+pageName;
    const canManage = pageName === 'manage' && O.Store.authenticated;
    const previous = canManage ? filters : O.readFilters({ period: '', college: '', department: '' });
    view.innerHTML='<div class="card" role="status">Loading teaching efficiency ratings…</div>';
    try {
      const result=await request('data'); if(token!==loadToken||!view.isConnected||location.hash.split('?')[0]!==route)return;
      root=view;data=result;terPage=pageName==='manage'&&!canManage?'faculty':pageName;isManage=canManage;
      const period=previous&&(previous.period==='all'||data.periods.some(p=>String(p.id)===previous.period))?previous.period:String(data.periods[0]?.id||'');
      const periodRecords=data.records.filter(r=>matchesPeriod(r,period));
      const college=previous&&periodRecords.some(r=>r.college===previous.college)?previous.college:'';
      const department=previous&&periodRecords.some(r=>(!college||r.college===college)&&r.department===previous.department)?previous.department:'';
      filters={period,college,department,search:previous?.search||''};
      page=1;graphPage.college=graphPage.department=1;graphMobile=window.innerWidth<=600;draw();
      if (pageName==='manage'&&!isManage) {
        root.querySelector('.section-head h2').textContent='Teaching Efficiency Rating Data';
        root.querySelector('.section-head p').textContent='Read-only access to faculty records and ratings.';
      }
    }
    catch(e) {
      if (token !== loadToken || location.hash.split('?')[0] !== route) return;
      view.innerHTML = `<div class="card"><h2>Teaching Efficiency Rating Unavailable</h2><p role="alert">${esc(e.message)}</p><button class="btn" type="button" data-retry>Try again</button></div>`;
      view.querySelector('[data-retry]').onclick = () => open(view, pageName);
    }
  }
  O.views.ter=view=>open(view,'summary');
  O.views['ter-performance']=view=>open(view,'performance');
  O.views['ter-faculty']=view=>open(view,'faculty');
  O.views['ter-manage']=view=>open(view,'manage');
})();
