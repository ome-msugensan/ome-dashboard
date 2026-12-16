// Project pictures for the Infrastructure Projects dashboard: cards that zoom into one project.
// Every figure comes from the quarterly records; only the pictures are listed here.
(function () {
  'use strict';
  const {esc} = window.OME;
  // A record gets pictures when its project code, or a distinctive part of its title, matches.
  // Picture files: img/infra/<key>.jpg (design view) and img/infra/<key>-plan.jpg (floor plan).
  // More pictures of a project are <key>-2.jpg, <key>-3.jpg and so on; set photos to how many there are.
  const PICTURES = [
    {key: 'complex', code: 'ACB-001-114-2026', title: /academic complex/i},
    {key: 'osa', code: 'AB (OSA) - 013 - 2025', title: /old osa/i, photos: 2},
    {key: 'cssh', title: /\bcssh\b/i},
    {key: 'siguel', title: /\bsiguel\b/i, photos: 3}
  ];
  const MONEY = [['appropriations', 'Appropriations'], ['allotment', 'Allotment'], ['obligations', 'Obligations'], ['disbursements', 'Disbursements']];
  const peso = new Intl.NumberFormat('en-PH', {style: 'currency', currency: 'PHP'});
  const has = value => value !== null && value !== undefined && value !== '';
  const text = value => has(value) ? esc(String(value)) : '—';
  const amount = value => has(value) ? peso.format(value) : '—';
  const percent = value => has(value) ? `${Number(value)}%` : '—';
  const share = value => Math.max(0, Math.min(100, Number(value) || 0));
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function pictureKey(record) {
    const match = PICTURES.find(p => p.code && p.code === record.code) || PICTURES.find(p => p.title.test(record.title));
    return match ? match.key : null;
  }
  // The number after ?v= changes when a picture is replaced, so browsers fetch the new one.
  const picture = (key, i = 0) => `img/infra/${key}${i ? '-' + (i + 1) : ''}.jpg?v=2`;
  function standing(record) {
    if (has(record.actual) && Number(record.actual) >= 100) return ['done', 'Completed'];
    if (!has(record.actual) || !has(record.target)) return ['none', 'Progress not reported'];
    const gap = Number(record.actual) - Number(record.target);
    return gap > 0 ? ['ahead', 'Ahead of schedule'] : gap < 0 ? ['behind', 'Behind schedule'] : ['ahead', 'On schedule'];
  }
  function slippage(record) {
    if (!has(record.actual) || !has(record.target)) return '—';
    const gap = Math.round((record.actual - record.target) * 100) / 100;
    return `${gap > 0 ? '+' : ''}${gap} pp`;
  }
  const pill = record => { const [tone, label] = standing(record); return `<span class="ipg-pill ipg-${tone}">${label}</span>`; };
  const bar = (width, tone) => `<span class="ipg-bar" aria-hidden="true"><span class="ipg-fill-${tone}" style="width:${share(width).toFixed(1)}%"></span></span>`;
  const progressText = record => `${percent(record.actual)} actual, ${percent(record.target)} target`;
  const rows = list => `<dl>${list.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join('')}</dl>`;

  function board(items) {
    return `<div class="ipg-board">${items.map(({record, key}) => `
      <button type="button" class="ipg-tile" data-open="${key}">
        <img src="${picture(key)}" alt="">
        <span class="ipg-tile-body">${pill(record)}<span class="ipg-tile-name">${esc(record.title)}</span>
          ${bar(record.actual, standing(record)[0])}<span class="ipg-muted">${progressText(record)}</span></span>
      </button>`).join('')}</div>`;
  }

  const count = key => PICTURES.find(p => p.key === key).photos || 1;
  const ofAllotment = (record, field) => Number(record.allotment) && has(record[field]) ? `${(record[field] / record.allotment * 100).toFixed(1)}%` : '—';
  let still = false; // "Keep cards still" stays chosen while moving between projects.

  // One big picture with the figures in cards over its corners; the cards slide aside for the mouse.
  function showcase(items, index) {
    const {record, key} = items[index];
    const step = d => items[(index + d + items.length) % items.length].key;
    const ring = 2 * Math.PI * 48;
    const top = Math.max(...MONEY.map(([field]) => Number(record[field]) || 0)) || 1;
    const jobs = (Number(record.jobs_m) || 0) + (Number(record.jobs_f) || 0);
    const total = count(key);
    const card = (place, title, body) => `<section class="ipg-card ipg-card-${place}" data-side="${place.split('-')[1]}"><h5>${title}</h5>${body}</section>`;
    return `<article class="ipg-detail">
      <div class="ipg-detail-head">
        <div class="ipg-title">${pill(record)}<h4 tabindex="-1">${esc(record.title)}</h4><p class="ipg-muted">${text(record.fund_source)}</p></div>
        <div class="ipg-buttons"><button type="button" class="btn ghost" data-open="">All projects</button>
          ${items.length > 1 ? `<button type="button" class="btn ghost" data-open="${step(-1)}">Previous project</button><button type="button" class="btn primary" data-open="${step(1)}">Next project</button>` : ''}</div>
      </div>
      <div class="ipg-wide">
        <div class="ipg-stage">
          <div class="ipg-picture">
            <div class="ipg-pane" data-pane="design"><img class="ipg-render" src="${picture(key)}" alt="Design rendering of ${esc(record.title)}${total > 1 ? `, picture 1 of ${total}` : ''}"></div>
            <div class="ipg-pane" data-pane="plan" hidden><div class="ipg-plan" tabindex="0" role="region" aria-label="Floor plan, scroll to move around"><img src="img/infra/${key}-plan.jpg" alt="Floor plan of ${esc(record.title)}" loading="lazy"></div></div>
          </div>
          ${card('top-left', 'Physical Accomplishment', `<div class="ipg-ring">
              <svg width="104" height="104" viewBox="0 0 120 120" role="img" aria-label="${progressText(record)}">
                <circle cx="60" cy="60" r="48" class="ipg-ring-back"></circle>
                <circle cx="60" cy="60" r="48" class="ipg-ring-${standing(record)[0]}" stroke-dasharray="${(ring * share(record.actual) / 100).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90 60 60)"></circle>
                <text x="60" y="68" text-anchor="middle">${percent(record.actual)}</text>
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
          ${total > 1 ? `<div class="ipg-thumbs">${Array.from({length: total}, (_, i) => `<button type="button" data-slide="${i}" aria-label="Show picture ${i + 1}" aria-pressed="${i === 0}"><img src="${picture(key, i)}" alt=""></button>`).join('')}</div>` : ''}
          <button type="button" class="btn primary" data-view="design" aria-pressed="true">Design view</button>
          <button type="button" class="btn ghost" data-view="plan" aria-pressed="false">Floor plan</button>
          <button type="button" class="btn ghost" data-magnify aria-pressed="false" hidden>Zoom into plan</button>
          <button type="button" class="btn ghost ipg-still" data-still aria-pressed="${still}">${still ? 'Let cards move' : 'Keep cards still'}</button>
        </div>
        <p class="ipg-muted ipg-hint">Move the mouse toward a card and it slides aside so you can see the picture.</p>
      </div>
    </article>`;
  }

  // The open project is kept in the address (?project=osa), so the browser Back button zooms out.
  function remember(key) {
    const [route, query] = location.hash.split('?');
    const params = new URLSearchParams(query);
    if (key) params.set('project', key); else params.delete('project');
    history.pushState(history.state, '', params.size ? route + '?' + params : route);
  }

  function mount(host, records) {
    const items = records.map(record => ({record, key: pictureKey(record)})).filter(item => item.key);
    host.hidden = !items.length;
    if (!items.length) return;
    let timer = null;
    function show(key, focus) {
      const index = items.findIndex(item => item.key === key);
      host.innerHTML = `<div class="infra-record-heading"><div><h3>Project Gallery</h3><p class="muted">${index < 0 ? 'Select a project to zoom in.' : 'Design, floor plan and progress for this project.'}</p></div>
        <span class="ipg-muted">Pictures for ${items.length} of ${records.length} projects</span></div>${index < 0 ? board(items) : showcase(items, index)}`;
      if (focus) (host.querySelector('h4') || host.querySelector('[data-open]')).focus({preventScroll: true});
    }
    function open(key) {
      clearTimeout(timer);
      remember(key);
      show(key, true);
      if (host.getBoundingClientRect().top < 0) host.scrollIntoView({block: 'start'});
    }
    // Cards near the mouse slide to their side of the picture, leaving a sliver in view.
    function dodge(event) {
      const stage = event.target.closest('.ipg-stage');
      if (!stage || still || event.pointerType !== 'mouse') return;
      const box = stage.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top;
      stage.querySelectorAll('.ipg-card').forEach(card => {
        const left = card.offsetLeft, top = card.offsetTop, width = card.offsetWidth, height = card.offsetHeight;
        const near = Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height)) < 60;
        const shift = card.dataset.side === 'left' ? -(left + width - 30) : stage.offsetWidth - left - 30;
        card.style.transform = near ? `translateX(${shift}px)` : '';
        card.classList.toggle('ipg-aside', near);
      });
    }
    function rest() {
      host.querySelectorAll('.ipg-card').forEach(card => { card.style.transform = ''; card.classList.remove('ipg-aside'); });
    }
    host.onpointermove = dodge;
    host.onpointerout = event => {
      const stage = event.target.closest('.ipg-stage');
      if (stage && !stage.contains(event.relatedTarget)) rest();
    };
    function setView(name) {
      host.querySelectorAll('[data-view]').forEach(button => {
        const on = button.dataset.view === name;
        button.setAttribute('aria-pressed', String(on));
        button.classList.toggle('primary', on);
        button.classList.toggle('ghost', !on);
      });
      host.querySelectorAll('[data-pane]').forEach(pane => { pane.hidden = pane.dataset.pane !== name; });
      host.querySelector('[data-magnify]').hidden = name !== 'plan';
      if (name !== 'plan') magnifyPlan(false);
    }
    // A zoomed-in plan gets the whole stage: the cards are put away until it is fitted again.
    function magnifyPlan(on) {
      host.querySelector('.ipg-plan').classList.toggle('ipg-magnified', on);
      host.querySelector('.ipg-stage').classList.toggle('ipg-reading', on);
      const button = host.querySelector('[data-magnify]');
      button.setAttribute('aria-pressed', String(on));
      button.textContent = on ? 'Fit whole plan' : 'Zoom into plan';
    }
    function slide(index) {
      const thumbs = [...host.querySelectorAll('[data-slide]')];
      thumbs.forEach((thumb, i) => thumb.setAttribute('aria-pressed', String(i === index)));
      const image = host.querySelector('.ipg-render');
      image.src = thumbs[index].querySelector('img').getAttribute('src');
      image.alt = image.alt.replace(/picture \d+ of/, `picture ${index + 1} of`);
      setView('design');
    }
    host.onclick = event => {
      const thumb = event.target.closest('[data-slide]');
      if (thumb) return slide(Number(thumb.dataset.slide));
      const keep = event.target.closest('[data-still]');
      if (keep) {
        still = !still;
        keep.setAttribute('aria-pressed', String(still));
        keep.textContent = still ? 'Let cards move' : 'Keep cards still';
        return rest();
      }
      const target = event.target.closest('[data-open]');
      if (target) {
        const grid = host.querySelector('.ipg-board');
        if (!grid || reducedMotion()) return open(target.dataset.open);
        if (grid.classList.contains('ipg-leaving')) return;
        grid.style.transformOrigin = `${target.offsetLeft - grid.offsetLeft + target.offsetWidth / 2}px ${target.offsetTop - grid.offsetTop + target.offsetHeight / 2}px`;
        grid.classList.add('ipg-leaving');
        timer = setTimeout(() => { if (host.isConnected) open(target.dataset.open); }, 380);
        return;
      }
      const view = event.target.closest('[data-view]');
      if (view) return setView(view.dataset.view);
      if (event.target.closest('[data-magnify]')) magnifyPlan(!host.querySelector('.ipg-plan').classList.contains('ipg-magnified'));
    };
    show(new URLSearchParams(location.hash.split('?')[1]).get('project'), false);
  }

  window.OMEInfraGallery = {mount};
})();
