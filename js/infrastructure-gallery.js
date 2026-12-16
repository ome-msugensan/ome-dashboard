// Project pictures for the Infrastructure Projects dashboard: cards that zoom into one project.
// Every figure comes from the quarterly records; only the pictures are listed here.
(function () {
  'use strict';
  const {esc} = window.OME;
  // A record gets pictures when its project code, or a distinctive part of its title, matches.
  // Picture files: img/infra/<key>.jpg (design view) and img/infra/<key>-plan.jpg (floor plan).
  const PICTURES = [
    {key: 'complex', code: 'ACB-001-114-2026', title: /academic complex/i},
    {key: 'osa', code: 'AB (OSA) - 013 - 2025', title: /old osa/i},
    {key: 'cssh', title: /\bcssh\b/i},
    {key: 'siguel', title: /\bsiguel\b/i}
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
        <img src="img/infra/${key}.jpg" alt="">
        <span class="ipg-tile-body">${pill(record)}<span class="ipg-tile-name">${esc(record.title)}</span>
          ${bar(record.actual, standing(record)[0])}<span class="ipg-muted">${progressText(record)}</span></span>
      </button>`).join('')}</div>`;
  }

  function showcase(items, index) {
    const {record, key} = items[index];
    const step = d => items[(index + d + items.length) % items.length].key;
    const ring = 2 * Math.PI * 48;
    const top = Math.max(...MONEY.map(([field]) => Number(record[field]) || 0)) || 1;
    const jobs = has(record.jobs_m) || has(record.jobs_f) ? String((Number(record.jobs_m) || 0) + (Number(record.jobs_f) || 0)) : '—';
    return `<article class="ipg-detail">
      <div class="ipg-detail-head">
        <div class="ipg-title">${pill(record)}<h4 tabindex="-1">${esc(record.title)}</h4><p class="ipg-muted">${text(record.fund_source)}</p></div>
        <div class="ipg-buttons"><button type="button" class="btn ghost" data-open="">All projects</button>
          ${items.length > 1 ? `<button type="button" class="btn ghost" data-open="${step(-1)}">Previous</button><button type="button" class="btn primary" data-open="${step(1)}">Next</button>` : ''}</div>
      </div>
      <div class="ipg-columns">
        <div class="ipg-media">
          <div class="ipg-buttons"><button type="button" class="btn primary" data-view="design" aria-pressed="true">Design view</button><button type="button" class="btn ghost" data-view="plan" aria-pressed="false">Floor plan</button></div>
          <div data-pane="design"><img class="ipg-render" src="img/infra/${key}.jpg" alt="Design rendering of ${esc(record.title)}"></div>
          <div data-pane="plan" hidden>
            <div class="ipg-plan" tabindex="0" role="region" aria-label="Floor plan, scroll to move around"><img src="img/infra/${key}-plan.jpg" alt="Floor plan of ${esc(record.title)}" loading="lazy"></div>
            <button type="button" class="btn ghost" data-magnify aria-pressed="false">Zoom into plan</button>
          </div>
        </div>
        <div class="ipg-facts">
          <h5>Physical Accomplishment</h5>
          <div class="ipg-ring">
            <svg width="128" height="128" viewBox="0 0 120 120" role="img" aria-label="${progressText(record)}">
              <circle cx="60" cy="60" r="48" class="ipg-ring-back"></circle>
              <circle cx="60" cy="60" r="48" class="ipg-ring-${standing(record)[0]}" stroke-dasharray="${(ring * share(record.actual) / 100).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90 60 60)"></circle>
              <text x="60" y="67" text-anchor="middle">${percent(record.actual)}</text>
            </svg>
            ${rows([['Target', percent(record.target)], ['Actual', percent(record.actual)], ['Slippage', slippage(record)]])}
          </div>
          <h5>Schedule</h5>
          ${rows([['Start', text(record.start_dates)], ['Planned end', text(record.end_dates)], ['Jobs generated', jobs]])}
        </div>
      </div>
      <div class="ipg-money">
        <div class="ipg-money-head"><h5>Financial Status</h5><span>Total project cost <strong>${amount(record.project_cost)}</strong></span></div>
        ${MONEY.map(([field, label], i) => `<div class="ipg-money-row"><span class="ipg-muted">${label}</span>${bar((Number(record[field]) || 0) / top * 100, i === 3 ? 'gold' : 'brand')}<strong>${amount(record[field])}</strong></div>`).join('')}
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
    host.onclick = event => {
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
      if (view) {
        host.querySelectorAll('[data-view]').forEach(button => {
          button.setAttribute('aria-pressed', String(button === view));
          button.classList.toggle('primary', button === view);
          button.classList.toggle('ghost', button !== view);
        });
        host.querySelectorAll('[data-pane]').forEach(pane => { pane.hidden = pane.dataset.pane !== view.dataset.view; });
        return;
      }
      const magnify = event.target.closest('[data-magnify]');
      if (magnify) {
        const on = host.querySelector('.ipg-plan').classList.toggle('ipg-magnified');
        magnify.setAttribute('aria-pressed', String(on));
        magnify.textContent = on ? 'Fit whole plan' : 'Zoom into plan';
      }
    };
    show(new URLSearchParams(location.hash.split('?')[1]).get('project'), false);
  }

  window.OMEInfraGallery = {mount};
})();
