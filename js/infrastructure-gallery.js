// Project pictures for the Infrastructure Projects dashboard: cards that zoom into one project.
// Every figure comes from the quarterly records; only the pictures are listed here.
(function () {
  'use strict';
  const {esc} = window.OME;
  // A record gets pictures when its project code, or a distinctive part of its title, matches.
  // Picture files: img/infra/<key>.jpg (design view) and img/infra/<key>-plan.jpg (floor plan).
  // More pictures of a project are <key>-2.jpg, <key>-3.jpg and so on; set photos to how many there are.
  const PICTURES = [
    {key: 'complex', code: 'ACB-001-114-2026', title: /^design and build of four storey msu gsc academic complex building$/i},
    {key: 'osa', code: 'AB (OSA) - 013 - 2025', title: /^retrofitting of academic building \(old osa\)$/i, photos: 2},
    {key: 'cssh', title: /^retrofitting of academic building \(cssh\)$/i},
    {key: 'siguel', title: /^retrofitting of academic building \(siguel\)$/i, photos: 3}
  ];
  const MONEY = [['appropriations', 'Appropriations'], ['allotment', 'Allotment'], ['obligations', 'Obligations'], ['disbursements', 'Disbursements']];
  const peso = new Intl.NumberFormat('en-PH', {style: 'currency', currency: 'PHP'});
  const has = value => value !== null && value !== undefined && value !== '';
  const text = value => has(value) ? esc(String(value)) : 'Not Reported';
  const amount = value => has(value) ? peso.format(value) : 'Not Reported';
  const percent = value => has(value) ? `${Number(value)}%` : 'Not Reported';
  const share = value => Math.max(0, Math.min(100, Number(value) || 0));
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function pictureKey(record) {
    const match = PICTURES.find(p => p.code && p.code === record.code) || PICTURES.find(p => p.title.test(record.title));
    return match ? match.key : `record-${Number(record.id)}`;
  }
  // The number after ?v= changes when a picture is replaced, so browsers fetch the new one.
  const picture = (key, i = 0) => `img/infra/${key}${i ? '-' + (i + 1) : ''}.jpg?v=2`;
  function standing(record) {
    if (has(record.actual) && Number(record.actual) >= 100) return ['done', '100% Physical Progress'];
    if (!has(record.actual) || !has(record.target)) return ['none', 'Not Reported'];
    const gap = Number(record.actual) - Number(record.target);
    return gap > 0 ? ['ahead', 'Above Target'] : gap < 0 ? ['behind', 'Below Target'] : ['ahead', 'On Target'];
  }
  function slippage(record) {
    if (!has(record.actual) || !has(record.target)) return 'Not Reported';
    const gap = Math.round((record.actual - record.target) * 100) / 100;
    return `${gap > 0 ? '+' : ''}${gap} pp`;
  }
  const pill = record => { const [tone, label] = standing(record); return `<span class="ipg-pill ipg-${tone}">${label}</span>`; };
  const bar = (width, tone) => `<span class="ipg-bar" aria-hidden="true"><span class="ipg-fill-${tone}" style="width:${share(width).toFixed(1)}%"></span></span>`;
  const progressText = record => `${percent(record.actual)} actual, ${percent(record.target)} target`;
  const rows = list => `<dl>${list.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('')}</dl>`;

  const imageNames={rendering:'Architectural Rendering',plan:'Floor Plan',progress:'Progress Photo',image:'Project Image'};
  function pictures(record,key) {
    const configured=PICTURES.find(p=>p.key===key);
    const supplied=(record.images||[]).map(m=>({src:`infrastructure_media_api.php?action=image&id=${Number(m.id)}`,label:imageNames[m.category]||'Project Image',date:m.image_date||'',plan:m.category==='plan'}));
    if(configured){for(let i=0;i<(configured.photos||1);i++)supplied.push({src:picture(key,i),label:'Project Image',date:'',plan:false});supplied.push({src:`img/infra/${key}-plan.jpg`,label:'Floor Plan',date:'',plan:true});}
    return {images:supplied.filter(m=>!m.plan),plans:supplied.filter(m=>m.plan)};
  }
  const imageLabel=photo=>photo.label+(photo.date?` · ${photo.date}`:'');
  function board(items) {
    return `<div class="ipg-board">${items.map(({record, key}) => `
      <button type="button" class="ipg-tile" data-open="${key}">
        ${pictures(record,key).images.length||pictures(record,key).plans.length?`<img src="${(pictures(record,key).images[0]||pictures(record,key).plans[0]).src}" alt="" loading="lazy">`:'<span class="ipg-image-empty"><svg aria-hidden="true" width="40" height="40" viewBox="0 0 40 40" fill="none"><path d="M5 33h30M9 33V16l11-8 11 8v17M15 33V23h10v10M15 17h2m6 0h2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Project Overview</span><small>No image provided</small></span>'}
        <span class="ipg-tile-body">${pill(record)}<span class="ipg-tile-name">${esc(record.title)}</span>
          ${bar(record.actual, standing(record)[0])}<span class="ipg-muted">${progressText(record)}</span></span>
      </button>`).join('')}</div>`;
  }

  const ofAllotment = (record, field) => Number(record.allotment) && has(record[field]) ? `${(record[field] / record.allotment * 100).toFixed(1)}%` : 'Not Reported';
  let still = false; // Cards move on hover unless the user chooses to keep them still.
  let historyHandler = null;

  // One big picture with the figures in cards over its corners; the cards slide aside for the mouse.
  function showcase(items, index) {
    const {record, key} = items[index];
    const step = d => items[(index + d + items.length) % items.length].key;
    const ring = 2 * Math.PI * 48;
    const top = Math.max(...MONEY.map(([field]) => Number(record[field]) || 0)) || 1;
    const jobs = (Number(record.jobs_m) || 0) + (Number(record.jobs_f) || 0);
    const photos=pictures(record,key),total=photos.images.length,first=photos.images[0],plan=photos.plans[0];
    const card = (place, title, body) => `<section class="ipg-card ipg-card-${place}" data-side="${place.split('-')[1]}"><h5>${title}</h5>${body}</section>`;
    const navigation=`<div class="ipg-detail-head"><div class="ipg-title">${pill(record)}<h4 tabindex="-1">${esc(record.title)}</h4><p class="ipg-muted">${text(record.fund_source)}</p></div><div class="ipg-buttons"><button type="button" class="btn ghost" data-show-record="${Number(record.id)}">View Full Record</button><button type="button" class="btn ghost" data-open="">All projects</button>${items.length>1?`<button type="button" class="btn ghost" data-open="${step(-1)}">Previous project</button><button type="button" class="btn primary" data-open="${step(1)}">Next project</button>`:''}</div></div>`;
    if(!first&&!plan) return `<article class="ipg-detail ipg-no-photo">${navigation}
      <div class="ipg-no-photo-note"><div><strong>Project Overview</strong><span>Physical and financial progress for the selected quarter.</span></div><span class="ipg-no-photo-badge">No image provided</span></div>
      <div class="ipg-overview-grid">
        <section class="ipg-overview-card ipg-overview-physical"><div class="ipg-overview-heading"><h5>Physical Accomplishment</h5><p>Progress against the quarterly target</p></div><div class="ipg-overview-progress"><div><span>Actual Progress</span><strong>${percent(record.actual)}</strong></div>${bar(record.actual,standing(record)[0])}</div><dl class="ipg-overview-stats"><div><dt>Target</dt><dd>${percent(record.target)}</dd></div><div><dt>Actual</dt><dd>${percent(record.actual)}</dd></div><div><dt>Slippage</dt><dd>${slippage(record)}</dd></div></dl></section>
        <section class="ipg-overview-card ipg-overview-finance"><div class="ipg-overview-heading"><h5>Financial Status</h5><p>Amounts reported for this project</p></div><div class="ipg-cost"><span>Total Project Cost</span><strong>${amount(record.project_cost)}</strong></div><dl class="ipg-finance-list">${MONEY.map(([field,label])=>`<div><dt>${label}</dt><dd>${amount(record[field])}</dd></div>`).join('')}</dl></section>
        <section class="ipg-overview-card ipg-overview-schedule"><div class="ipg-overview-heading"><h5>Schedule and Remarks</h5><p>Project timeline and updates</p></div><dl class="ipg-schedule-grid"><div><dt>Start</dt><dd>${text(record.start_dates)}</dd></div><div><dt>Planned End</dt><dd>${text(record.end_dates)}</dd></div>${jobs?`<div><dt>Jobs Generated</dt><dd>${jobs}</dd></div>`:''}</dl><div class="ipg-overview-remarks"><span>Remarks</span><p>${text(record.remarks)}</p></div></section>
        <section class="ipg-overview-card ipg-overview-budget"><div class="ipg-overview-heading"><h5>Budget Use</h5><p>Share of allotment reported</p></div><div class="ipg-budget-grid">${[['obligations','Obligated'],['disbursements','Disbursed']].map(([field,label])=>`<div class="ipg-budget-metric"><span>${label}</span><strong>${ofAllotment(record,field)}</strong>${Number(record.allotment)>0&&has(record[field])?bar(Number(record[field])/Number(record.allotment)*100,field==='disbursements'?'gold':'brand'):''}</div>`).join('')}</div></section>
      </div></article>`;
    const initialView=first?'design':'plan';
    return `<article class="ipg-detail">
      ${navigation}
      <div class="ipg-wide">
        <div class="ipg-stage">
          <div class="ipg-picture">
            <div class="ipg-pane" data-pane="design" ${initialView==='plan'?'hidden':''}><div class="ipg-zoom-surface" tabindex="0" role="region" aria-label="Project image; use arrow keys to scroll when zoomed">${first?`<img class="ipg-render" src="${first.src}" alt="${esc(imageLabel(first))} of ${esc(record.title)}" draggable="false">`:''}</div></div>
            <div class="ipg-pane" data-pane="plan" ${initialView==='plan'?'':'hidden'}><div class="ipg-plan ipg-zoom-surface" tabindex="0" role="region" aria-label="Floor plan; use arrow keys to scroll when zoomed">${plan?`<img src="${plan.src}" alt="${esc(imageLabel(plan))} of ${esc(record.title)}" loading="lazy" draggable="false">`:''}</div></div>
          </div>
          <div class="ipg-zoom-controls" role="group" aria-label="Image zoom"><button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out" disabled>−</button><output data-zoom-level aria-live="polite">100%</output><button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-zoom="reset" class="ipg-zoom-reset" disabled>Reset</button></div>
          ${card('top-left', 'Physical Accomplishment', `<div class="ipg-ring">
              <svg width="104" height="104" viewBox="0 0 120 120" role="img" aria-label="${progressText(record)}">
                <circle cx="60" cy="60" r="48" class="ipg-ring-back"></circle>
                <circle cx="60" cy="60" r="48" class="ipg-ring-${standing(record)[0]}" stroke-dasharray="${(ring * share(record.actual) / 100).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90 60 60)"></circle>
                <text x="60" y="68" text-anchor="middle">${has(record.actual)?percent(record.actual):'—'}</text>
              </svg>
              ${rows([['Target', percent(record.target)], ['Actual', percent(record.actual)], ['Slippage', slippage(record)]])}
            </div>`)}
          ${card('top-right', 'Financial Status', `<span class="ipg-muted">Total project cost</span><strong class="ipg-big">${amount(record.project_cost)}</strong>
            ${MONEY.map(([field, label], i) => `<div class="ipg-money-row"><span>${label}</span><strong>${amount(record[field])}</strong>${bar((Number(record[field]) || 0) / top * 100, i === 3 ? 'gold' : 'brand')}</div>`).join('')}`)}
          ${card('bottom-left', 'Schedule', rows([['Start', text(record.start_dates)], ['Planned end', text(record.end_dates)],
            ...(jobs ? [['Jobs generated', String(jobs)]] : []), ...(has(record.remarks) ? [['Remarks', `<span class="ipg-remarks">${esc(String(record.remarks))}</span>`]] : [])]))}
          ${card('bottom-right', 'Budget Use', `<div class="ipg-use"><div><strong class="ipg-big">${ofAllotment(record, 'obligations')}</strong><span class="ipg-muted">of allotment obligated</span></div>
            <div><strong class="ipg-big">${ofAllotment(record, 'disbursements')}</strong><span class="ipg-muted">of allotment disbursed</span></div></div>`)}
        </div>
        <div class="ipg-dock">
          ${total > 1 ? `<div class="ipg-thumbs" data-thumbs="design">${photos.images.map((photo,i)=>`<button type="button" data-slide="${i}" data-label="${esc(imageLabel(photo))}" aria-label="Show ${esc(imageLabel(photo))}, image ${i + 1}" aria-pressed="${i === 0}"><img src="${photo.src}" alt=""></button>`).join('')}</div>` : ''}
          ${photos.plans.length>1?`<div class="ipg-thumbs" data-thumbs="plan" ${initialView==='plan'?'':'hidden'}>${photos.plans.map((photo,i)=>`<button type="button" data-plan-slide="${i}" data-label="${esc(imageLabel(photo))}" aria-label="Show ${esc(imageLabel(photo))}, image ${i+1}" aria-pressed="${i===0}"><img src="${photo.src}" alt=""></button>`).join('')}</div>`:''}
          ${first?'<button type="button" class="btn primary" data-view="design" aria-pressed="true">Project Images</button>':''}
          ${plan?`<button type="button" class="btn ${initialView==='plan'?'primary':'ghost'}" data-view="plan" aria-pressed="${initialView==='plan'}">Floor Plan</button>`:''}
          <button type="button" class="btn ghost" data-hide-cards aria-pressed="false">Hide Project Details</button>
          <button type="button" class="btn ghost ipg-still" data-still aria-pressed="${still}">${still ? 'Let cards move' : 'Keep cards still'}</button>
        </div>
        <p class="ipg-muted ipg-caption" data-picture-label data-plan-label="${esc(plan?imageLabel(plan):'Floor Plan')}" data-original="${esc(first?imageLabel(first):'')}">${esc(imageLabel(first||plan))}</p><p class="ipg-muted ipg-zoom-help">Use + or − to zoom. Drag or scroll the image to move around when zoomed.</p>
        <p class="ipg-muted ipg-hint">${still?'Project details remain still.':'Move the mouse toward a card to move it aside.'}</p>
      </div>
    </article>`;
  }

  // The open project is kept in the address (?project=osa), so the browser Back button zooms out.
  function remember(key) {
    const [route, query] = location.hash.split('?');
    const params = new URLSearchParams(query);
    if (key) params.set('project', key); else params.delete('project');
    const next = params.size ? route + '?' + params : route;
    if (next !== location.hash) history.pushState(history.state, '', next);
  }

  function mount(host, records) {
    const items = records.map(record => ({record, key: pictureKey(record)}));
    host.hidden = !items.length;
    if (!items.length) return;
    if (historyHandler) window.removeEventListener('ome:infra-project-history', historyHandler);
    let timer = null, pointerFrame = 0, latestPointer = null, slideRequest = 0, zoom = 100, dragging = null;
    function show(key, focus) {
      cancelAnimationFrame(pointerFrame); pointerFrame = 0; latestPointer = null; slideRequest++; zoom=100; dragging=null;
      const index = items.findIndex(item => item.key === key);
      const selectedPictures=index<0?null:pictures(items[index].record,items[index].key);
      host.innerHTML = `<div class="infra-record-heading"><div><h3>Project Gallery</h3><p class="muted">${index < 0 ? 'Select a project to view its details.' : selectedPictures.images.length||selectedPictures.plans.length?'Project images, floor plan and progress.':'Project progress and financial overview.'}</p></div>
        <span class="ipg-muted">Images for ${items.filter(({record,key})=>{const p=pictures(record,key);return p.images.length||p.plans.length;}).length} of ${records.length} projects</span></div>${index < 0 ? board(items) : showcase(items, index)}`;
      if (focus) (host.querySelector('h4') || host.querySelector('[data-open]')).focus({preventScroll: true});
    }
    function open(key) {
      clearTimeout(timer);
      remember(key);
      show(key, true);
      if (host.getBoundingClientRect().top < 0) host.scrollIntoView({block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth'});
    }
    historyHandler = () => { if (!host.isConnected) return; clearTimeout(timer); show(new URLSearchParams(location.hash.split('?')[1]).get('project'), false); };
    window.addEventListener('ome:infra-project-history', historyHandler);
    // Cards near the mouse slide to their side of the picture, leaving a sliver in view.
    function dodge() {
      pointerFrame = 0;
      if (!latestPointer || !host.isConnected || still || reducedMotion()) return;
      const {stage, clientX, clientY} = latestPointer;
      if (!stage.isConnected || stage.clientWidth <= 760) return;
      const box = stage.getBoundingClientRect(), x = clientX - box.left, y = clientY - box.top;
      stage.querySelectorAll('.ipg-card').forEach(card => {
        const left = card.offsetLeft, top = card.offsetTop, width = card.offsetWidth, height = card.offsetHeight;
        const near = Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height)) < 60;
        const shift = card.dataset.side === 'left' ? -(left + width - 30) : stage.offsetWidth - left - 30;
        card.style.transform = near ? `translateX(${shift}px)` : '';
        card.classList.toggle('ipg-aside', near);
      });
    }
    function rest() {
      cancelAnimationFrame(pointerFrame); pointerFrame = 0; latestPointer = null;
      host.querySelectorAll('.ipg-card').forEach(card => { card.style.transform = ''; card.classList.remove('ipg-aside'); });
    }
    host.onpointermove = event => {
      if(dragging && event.pointerId===dragging.pointerId){dragging.surface.scrollLeft=dragging.left-(event.clientX-dragging.x);dragging.surface.scrollTop=dragging.top-(event.clientY-dragging.y);return;}
      const stage = event.target.closest('.ipg-stage');
      if (!stage || still || event.pointerType !== 'mouse' || reducedMotion()) return;
      latestPointer = {stage, clientX: event.clientX, clientY: event.clientY};
      if (!pointerFrame) pointerFrame = requestAnimationFrame(dodge);
    };
    host.onpointerout = event => {
      const stage = event.target.closest('.ipg-stage');
      if (stage && !stage.contains(event.relatedTarget)) rest();
    };
    host.onpointerdown = event => {
      const surface=event.target.closest('.ipg-zoom-surface');
      if(!surface||zoom<=100||event.pointerType!=='mouse'||event.button!==0)return;
      rest();dragging={surface,pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:surface.scrollLeft,top:surface.scrollTop};
      surface.setPointerCapture(event.pointerId);surface.classList.add('is-dragging');event.preventDefault();
    };
    const finishDrag=event=>{if(dragging&&event.pointerId===dragging.pointerId){dragging.surface.classList.remove('is-dragging');dragging=null;}};
    host.onpointerup=finishDrag;host.onpointercancel=finishDrag;host.onlostpointercapture=finishDrag;
    function setZoom(value) {
      const surface=host.querySelector('[data-pane]:not([hidden]) .ipg-zoom-surface');if(!surface)return;
      const old=zoom/100, next=Math.max(100,Math.min(300,value));
      const x=(surface.scrollLeft+surface.clientWidth/2)/old,y=(surface.scrollTop+surface.clientHeight/2)/old;
      zoom=next;surface.style.setProperty('--ipg-zoom-size',zoom+'%');surface.classList.toggle('is-zoomed',zoom>100);
      surface.scrollLeft=x*(zoom/100)-surface.clientWidth/2;surface.scrollTop=y*(zoom/100)-surface.clientHeight/2;
      host.querySelector('[data-zoom-level]').textContent=zoom+'%';
      host.querySelector('[data-zoom="out"]').disabled=zoom===100;host.querySelector('[data-zoom="in"]').disabled=zoom===300;host.querySelector('[data-zoom="reset"]').disabled=zoom===100;
    }
    function setView(name) {
      if (name === 'plan') slideRequest++;
      host.querySelectorAll('[data-view]').forEach(button => {
        const on = button.dataset.view === name;
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('primary', on);
        button.classList.toggle('ghost', !on);
      });
      host.querySelectorAll('[data-pane]').forEach(pane => { pane.hidden = pane.dataset.pane !== name; });
      host.querySelectorAll('[data-thumbs]').forEach(group=>{group.hidden=group.dataset.thumbs!==name;});
      zoom=100;setZoom(100);
      const caption=host.querySelector('[data-picture-label]');
      if(name==='plan')caption.textContent=host.querySelector('[data-plan-slide][aria-pressed="true"]')?.dataset.label||caption.dataset.planLabel;else caption.textContent=host.querySelector('[data-slide][aria-pressed="true"]')?.dataset.label||caption.dataset.original||caption.textContent;
    }
    async function slide(index) {
      const thumbs = [...host.querySelectorAll('[data-slide]')];
      if (!thumbs[index]) return;
      const image = host.querySelector('.ipg-render'), src = thumbs[index].querySelector('img').getAttribute('src'), request = ++slideRequest;
      const preload = new Image(); preload.src = src;
      try { if (preload.decode) await preload.decode(); } catch (_) { /* Let the image element handle load errors. */ }
      if (request !== slideRequest || !image.isConnected) return;
      thumbs.forEach((thumb, i) => thumb.setAttribute('aria-pressed', String(i === index)));
      image.src = src;
      image.alt = `${thumbs[index].dataset.label} of ${host.querySelector('.ipg-title h4').textContent}`;
      host.querySelector('[data-picture-label]').textContent=thumbs[index].dataset.label;
      setView('design');
    }
    host.onclick = event => {
      const planThumb=event.target.closest('[data-plan-slide]');
      if(planThumb){const image=host.querySelector('.ipg-plan img');image.src=planThumb.querySelector('img').getAttribute('src');image.alt=planThumb.dataset.label+' of '+host.querySelector('.ipg-title h4').textContent;host.querySelectorAll('[data-plan-slide]').forEach(button=>button.setAttribute('aria-pressed',String(button===planThumb)));host.querySelector('[data-picture-label]').textContent=planThumb.dataset.label;setZoom(100);return;}
      const zoomButton=event.target.closest('[data-zoom]');
      if(zoomButton){setZoom(zoomButton.dataset.zoom==='reset'?100:zoom+(zoomButton.dataset.zoom==='in'?25:-25));return;}
      const full=event.target.closest('[data-show-record]');
      if(full){const details=document.querySelector(`.infra-entry[data-project-id="${Number(full.dataset.showRecord)}"] details`);if(details){details.open=true;details.scrollIntoView({block:'start',behavior:reducedMotion()?'auto':'smooth'});details.querySelector('summary').focus({preventScroll:true});}return;}
      const thumb = event.target.closest('[data-slide]');
      if (thumb) return slide(Number(thumb.dataset.slide));
      const keep = event.target.closest('[data-still]');
      if (keep) {
        still = !still;
        keep.setAttribute('aria-pressed', String(still));
        keep.textContent = still ? 'Let cards move' : 'Keep cards still';
        host.querySelector('.ipg-hint').textContent=still?'Project details remain still.':'Move the mouse toward a card to move it aside.';
        return rest();
      }
      const hide=event.target.closest('[data-hide-cards]');
      if(hide){const hidden=hide.getAttribute('aria-pressed')!=='true';hide.setAttribute('aria-pressed',String(hidden));hide.textContent=hidden?'Show Project Details':'Hide Project Details';host.querySelector('.ipg-stage').classList.toggle('ipg-hidden-cards',hidden);return rest();}
      const target = event.target.closest('[data-open]');
      if (target) {
        const grid = host.querySelector('.ipg-board');
        if (!grid || reducedMotion()) return open(target.dataset.open);
        if (grid.classList.contains('ipg-leaving')) return;
        grid.style.transformOrigin = `${target.offsetLeft - grid.offsetLeft + target.offsetWidth / 2}px ${target.offsetTop - grid.offsetTop + target.offsetHeight / 2}px`;
        grid.classList.add('ipg-leaving');
        timer = setTimeout(() => { if (host.isConnected) open(target.dataset.open); }, 180);
        return;
      }
      const view = event.target.closest('[data-view]');
      if (view) return setView(view.dataset.view);
    };
    show(new URLSearchParams(location.hash.split('?')[1]).get('project'), false);
  }

  window.OMEInfraGallery = {mount};
})();
