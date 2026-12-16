// Homepage: highlight cards with charts and Facebook posts.
// Public snapshots and posts are editable. Signed-in dashboards supply current summary figures.
(function () {
  'use strict';
  const MAROON = '#7a0b58', GOLD = '#ffaa0c', BLUSH = '#f0dce9', GRID = '#eadce5', INK = '#2b1026', MUTED = '#6a5565';
  const DEFAULTS = {
    asOf: 'November 2026',
    surveys: { score: 82.6, label: 'Very Satisfactory', mean: 4.13 },
    ter: { score: 94.43, records: 363 },
    licensure: { programs: 12, periods: 183, firstTakers: 8985, firstPassers: 6992, overallTakers: 13443, overallPassers: 8256 },
    kpi: { directions: 8, kpis: 42, actuals: 30 },
    finance: {
      headline: 'Release Rates Held at 93–97% Almost Every Year', low: 93, high: 97,
      series: [{ label: '2020', value: 92.6 }, { label: '2021', value: 96.1 }, { label: '2022', value: 94.4 }, { label: '2023', value: 95.9 }, { label: '2024', value: 97.2 }, { label: '2025', value: 37.1 }, { label: '2026', value: 92.8 }]
    },
    publications: { publications: 55, authors: 93, departments: 19, series: [] },
    annual: { note: 'Browse the university’s annual reports and previous editions.' },
    posts: [
      { title: 'OME Branding', desc: 'The new look of the Office of Monitoring and Evaluation.', image: 'img/posts/ome-branding.jpg', href: 'https://www.facebook.com/share/p/18bG3j1skB/' },
      { title: 'Top 5 Academic Departments in Scopus-Indexed Publications', desc: 'Departments with the highest number of Scopus-indexed publications in 2026.', image: 'img/posts/scopus-departments.jpg', href: 'https://www.facebook.com/share/p/19pkY31X4Q/' },
      { title: 'Top 3 Offices in Client Satisfaction Survey', desc: 'The offices with the highest Client Satisfaction Survey results.', image: 'img/posts/top-offices-css.jpg', href: 'https://www.facebook.com/share/p/1FgwHW59wi/' }
    ]
  };

  const clone = value => JSON.parse(JSON.stringify(value));
  const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const num = value => Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const pct = value => value == null ? '—' : `${+Number(value).toFixed(2)}%`;
  const ratio = (part, whole) => whole > 0 ? Math.round(part / whole * 1000) / 10 : 0;
  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const arrow = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

  let data = clone(DEFAULTS), saved = clone(DEFAULTS), live = {}, canEdit = false, editMode = false, root = null, charts = [], loaded = false, signedIn = false;
  const longDate = value => value ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z')) : '';
  const quarterLabel = value => value ? 'Quarter ' + value.slice(-1) + ', ' + value.slice(0, 4) : 'No reporting quarter';
  const context = text => text ? `<p class="hp-card-text hp-card-period">${esc(text)}</p>` : '';
  const snapshot = source => Object.hasOwn(live, source) && !editMode ? 'Current dashboard records' : (data.asOf ? 'Published snapshot · ' + data.asOf : 'Published snapshot');

  function merge(saved) {
    const out = clone(DEFAULTS);
    if (!saved || typeof saved !== 'object') return out;
    for (const key of Object.keys(out)) {
      if (saved[key] === undefined || saved[key] === null) continue;
      if (Array.isArray(out[key])) { if (Array.isArray(saved[key])) out[key] = key === 'posts' ? saved[key].map((post, n) => Object.assign({ desc: '', image: (DEFAULTS.posts[n] || {}).image || '' }, post)) : saved[key]; }
      else if (typeof out[key] === 'object') out[key] = Object.assign(out[key], saved[key]);
      else out[key] = saved[key];
    }
    return out;
  }

  /* ---------- charts ---------- */
  function chartBase() { return { responsive: true, maintainAspectRatio: false, animation: reduced() ? false : { duration: 600 } }; }
  function donut(canvas, value, total, colour, labels) {
    charts.push(new Chart(canvas, { type: 'doughnut', data: { labels, datasets: [{ data: [value, Math.max(0, total - value)], backgroundColor: [colour, BLUSH], borderWidth: 0 }] },
      options: Object.assign(chartBase(), { cutout: '74%', plugins: { legend: { display: false }, tooltip: { enabled: true } } }) }));
  }
  function draw(card, drawer) {
    const canvas = root.querySelector(`[data-card="${card}"] canvas`);
    if (canvas && window.Chart) drawer(canvas);
  }
  function drawAll() {
    charts.forEach(chart => chart.destroy()); charts = [];
    if (!window.Chart) return;
    Chart.defaults.font.family = '"Poppins", system-ui, sans-serif';
    Chart.defaults.color = MUTED;
    draw('surveys', c => donut(c, data.surveys.score, 100, MAROON, ['Rating', 'Remaining']));
    draw('ter', c => donut(c, data.ter.score, 100, GOLD, ['Average Rating', 'Remaining']));
    draw('kpi', c => donut(c, Number(data.kpi.withActuals ?? data.kpi.actuals), Number(data.kpi.kpis), MAROON, ['KPIs with yearly actuals', 'Awaiting actuals']));
    draw('finance', c => {
      const series = data.finance.series;
      charts.push(new Chart(c, { type: 'line', data: { labels: series.map(r => r.label), datasets: [
        { label: 'Lower band', data: series.map(() => data.finance.low), borderWidth: 0, pointRadius: 0, fill: false },
        { label: `Band ${data.finance.low}–${data.finance.high}%`, data: series.map(() => data.finance.high), borderWidth: 0, pointRadius: 0, backgroundColor: 'rgba(255,170,12,.22)', fill: '-1' },
        { label: 'Release rate (%)', data: series.map(r => r.value), borderColor: MAROON, backgroundColor: MAROON, borderWidth: 3, pointRadius: 4, tension: 0 }
      ] }, options: Object.assign(chartBase(), { scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' }, grid: { color: GRID } }, x: { grid: { display: false } } },
        plugins: { legend: { display: false }, tooltip: { filter: item => item.datasetIndex === 2, callbacks: { label: item => `Release rate: ${item.parsed.y}%` } } } }) }));
    });
    draw('licensure', c => {
      const l = data.licensure;
      charts.push(new Chart(c, { type: 'bar', data: { labels: ['First-time takers', 'All takers'], datasets: [
        { label: 'Takers', data: [l.firstTakers, l.overallTakers], backgroundColor: MAROON, borderRadius: 6 },
        { label: 'Passers', data: [l.firstPassers, l.overallPassers], backgroundColor: GOLD, borderRadius: 6 }
      ] }, options: Object.assign(chartBase(), { scales: { y: { beginAtZero: true, grid: { color: GRID }, ticks: { callback: v => num(v) } }, x: { grid: { display: false } } }, plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, usePointStyle: true } }, tooltip: { callbacks: { label: item => `${item.dataset.label}: ${num(item.parsed.y)}` } } } }) }));
    });
    draw('publications', c => {
      const series = data.publications.series;
      charts.push(new Chart(c, { type: 'bar', data: { labels: series.map(r => r.label), datasets: [{ label: 'Publications', data: series.map(r => r.value), backgroundColor: MAROON, borderRadius: 6 }] },
        options: Object.assign(chartBase(), { scales: { y: { beginAtZero: true, grid: { color: GRID }, ticks: { precision: 0 } }, x: { grid: { display: false } } }, plugins: { legend: { display: false } } }) }));
    });
  }

  /* ---------- markup ---------- */
  function head(kind, key) {
    return `<div class="hp-card-head"><span class="hp-card-kind">${esc(kind)}</span><button class="hp-card-edit" type="button" data-edit="${key}" aria-label="Edit ${esc(kind)} figures">Edit</button></div>`;
  }
  function more(href, label) {
    return `<a class="hp-card-more" href="${href}">${esc(label)} ${arrow}</a>`;
  }
  function stat(value, label) { return `<div class="hp-stat"><span class="hp-stat-n">${esc(value)}</span><span class="hp-stat-l">${esc(label)}</span></div>`; }
  function ring(card, centre, sub, alt) {
    return `<div class="hp-ring" data-card-chart><canvas role="img" aria-label="${esc(alt)}"></canvas><div class="hp-ring-centre"><strong>${esc(centre)}</strong><span>${esc(sub)}</span></div></div>`;
  }

  function cards() {
    const d = data, l = d.licensure;
    const firstRate = ratio(l.firstPassers, l.firstTakers), overallRate = ratio(l.overallPassers, l.overallTakers);
    const pubSeries = d.publications.series.length > 0;
    const infra = live.infrastructure;
    const low = d.finance.low, high = d.finance.high;
    return `
      <article class="hp-card" data-card="surveys">${head('Surveys', 'surveys')}
        ${ring('surveys', pct(d.surveys.score), d.surveys.label, `Overall Satisfaction Rating ${pct(d.surveys.score)}`)}
        <p class="hp-card-title">Overall Satisfaction Rating</p>
        <p class="hp-card-text"><span class="hp-pill">${esc(d.surveys.label)}</span> ${d.surveys.mean == null ? 'Awaiting rated responses' : `Weighted mean ${esc(d.surveys.mean)} / 5`}</p>
        ${context(d.surveys.from ? `${longDate(d.surveys.from)} to ${longDate(d.surveys.to)}` : snapshot('surveys'))}
        ${more('#/dashboard', 'Open survey dashboard')}</article>
      <article class="hp-card" data-card="ter">${head('Teaching Efficiency Rating', 'ter')}
        ${ring('ter', pct(d.ter.score), 'out of 100', `Average teaching efficiency rating ${pct(d.ter.score)}`)}
        <p class="hp-card-title">Average Rating</p>
        <p class="hp-card-text">Across ${num(d.ter.records)} faculty records</p>
        ${context(d.ter.period || snapshot('ter'))}
        ${more('#/ter' + (d.ter.periodId ? '?period=' + encodeURIComponent(d.ter.periodId) : ''), 'View teaching efficiency results')}</article>
      <article class="hp-card" data-card="kpi">${head('University KPIs', 'kpi')}
        ${ring('kpi', `${num(d.kpi.withActuals ?? d.kpi.actuals)}/${num(d.kpi.kpis)}`, 'KPIs with actuals', `${d.kpi.withActuals ?? d.kpi.actuals} of ${d.kpi.kpis} KPIs have yearly actuals recorded`)}
        <p class="hp-card-title">${num(d.kpi.directions)} Strategic Directions</p>
        <p class="hp-card-text">${num(d.kpi.kpis)} KPIs monitored, ${num(d.kpi.actuals)} yearly actuals recorded</p>
        ${context(d.kpi.firstYear ? (d.kpi.firstYear === d.kpi.lastYear ? String(d.kpi.firstYear) : `${d.kpi.firstYear}–${d.kpi.lastYear}`) : snapshot('kpi'))}
        ${more('#/kpi', 'Explore university indicators')}</article>
      <article class="hp-card hp-wide" data-card="finance">${head('Financial Performance', 'finance')}
        <p class="hp-card-title">${esc(d.finance.headline)}</p>
        <div class="hp-line"><canvas role="img" aria-label="Share of appropriation released each year: ${esc(d.finance.series.map(r => `${r.label} ${r.value}%`).join(', '))}"></canvas></div>
        <p class="hp-card-text">Share of the appropriation released each year. The shaded band marks ${low}–${high}%.</p>
        ${context(d.finance.coverage || snapshot('finance'))}
        ${more('#/finance', 'Explore financial performance')}</article>
      <article class="hp-card" data-card="publications">${head('Publications', 'publications')}
        <p class="hp-card-title">Scopus-Indexed Research</p>
        <div class="hp-stats">${stat(num(d.publications.publications), 'Distinct publications')}${stat(num(d.publications.authors), 'Contributing authors')}${stat(num(d.publications.departments), 'Departments / laboratories')}</div>
        ${pubSeries ? '<div class="hp-line hp-line-short"><canvas role="img" aria-label="Publications per year"></canvas></div>' : ''}
        ${context(live.publications && !editMode ? 'MSU–General Santos · All publication years' : snapshot('publications'))}
        ${more('#/publications-dashboard', 'Open publications dashboard')}</article>
      <article class="hp-card hp-full" data-card="licensure">${head('Licensure Performance', 'licensure')}
        <div class="hp-licensure">
          <div class="hp-bars"><canvas role="img" aria-label="Takers and passers: first-time ${num(l.firstTakers)} and ${num(l.firstPassers)}, all takers ${num(l.overallTakers)} and ${num(l.overallPassers)}"></canvas></div>
          <div class="hp-licensure-text">
            <p class="hp-card-title">${num(l.programs)} Programs with Examination Records</p>
            <p class="hp-card-text">${num(l.periods)} matching examination periods, MSU-GSC takers</p>
            <div class="hp-stats">${stat(num(l.firstTakers), 'First-time takers')}${stat(num(l.firstPassers), `First-time passers${l.firstTakers > 0 ? ' (' + pct(firstRate) + ')' : ''}`)}${stat(num(l.overallTakers), 'Overall takers')}${stat(num(l.overallPassers), `Overall passers${l.overallTakers > 0 ? ' (' + pct(overallRate) + ')' : ''}`)}</div>
            ${context(live.licensure && !editMode ? 'All exam periods for active programs' : snapshot('licensure'))}
            ${more('#/licensure?program=all', 'Compare licensure results')}
          </div>
        </div></article>
      <article class="hp-card hp-full hp-strip" data-card="infrastructure">
        <span class="hp-card-kind">Infrastructure Projects</span>
        <p class="hp-card-text">${infra?.period ? `${num(infra.projects)} project records · ${num(infra.completed || 0)} at 100% physical progress · ${quarterLabel(infra.period)}` : 'Browse quarterly project progress, spending, and targets.'}</p>
        ${more('#/infrastructure' + (infra?.period ? '?quarter=' + encodeURIComponent(infra.period) : ''), 'Open infrastructure dashboard')}</article>
      <article class="hp-card hp-full hp-strip" data-card="annual">${head('Annual Reports', 'annual')}
        <p class="hp-card-text">${esc(live.annual && !editMode ? (Number(live.annual.reports) ? `${num(live.annual.reports)} reports registered with OME · Most recent reporting year ${live.annual.latestYear}` : 'Browse the annual report collection.') : d.annual.note)}</p>${more('#/annual-report', 'Browse annual reports')}</article>`;
  }

  function posts() {
    const box = root.querySelector('#hp-posts');
    box.innerHTML = data.posts.length ? data.posts.map(post => `<a class="hp-post" href="${esc(post.href)}" target="_blank" rel="noopener noreferrer">
        <span class="hp-post-img">${post.image ? `<img src="${esc(post.image)}" alt="" loading="lazy">` : ''}</span>
        <span class="hp-post-body"><span class="hp-post-title">${esc(post.title)}</span><span class="hp-post-desc">${esc(post.desc)}</span>
        <span class="hp-post-cta">Read on Facebook ${arrow}</span></span></a>`).join('')
      : '<p class="hp-empty">No posts to show yet.</p>';
  }

  function render() {
    const host = root.querySelector('#hp-cards');
    if (!loaded) { host.innerHTML = '<p class="hp-empty" role="status">Loading highlights…</p>'; return; }
    data = clone(saved);
    if (signedIn && !editMode) {
      for (const key of ['surveys', 'ter', 'kpi', 'licensure', 'publications']) {
        if (live[key]) Object.assign(data[key], live[key]);
      }
      const changes = live.finance?.years;
      const changed = changes && Object.keys(changes).length > 0;
      const source = window.OMEFinanceFigures && (changed ? window.OMEFinanceFigures.withSaved(changes) : window.OMEFinanceFigures);
      if (source) Object.assign(data.finance, {
        headline: 'Annual Allotment Release Rates',
        coverage: changed ? `Fiscal years ${source.years[0]}–${source.years[source.years.length - 1]}` : 'Fiscal years 2020–2025 · 2026 through July',
        series: source.years.map((year, i) => ({ label: String(year), value: +(source.release.allot[i] / source.release.approp[i] * 100).toFixed(1) }))
      });
    }
    host.innerHTML = cards();
    root.querySelector('#hp-asof').textContent = signedIn && !editMode ? 'Reporting periods are shown on each card' : (data.asOf ? `Published snapshot · ${data.asOf}` : '');
    root.querySelector('.hp').classList.toggle('hp-editing', canEdit && editMode);
    const toggle = root.querySelector('#hp-mode');
    if (toggle) {
      toggle.hidden = !canEdit;
      toggle.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String((button.dataset.mode === 'edit') === editMode)));
    }
    root.querySelector('#hp-banner').hidden = !(canEdit && editMode);
    drawAll();
    if (!window.Chart && window.OMESections) {
      window.OMESections.charts().then(available => { if (available && host.isConnected) drawAll(); });
    }
    posts();
  }

  /* ---------- editing ---------- */
  const SPECS = {
    asOf: { title: 'Date Note', fields: [['asOf', 'Figures as of', 'text', 'e.g. November 2026']] },
    surveys: { title: 'Surveys', fields: [['surveys.score', 'Overall Satisfaction Rating (%)', 'number'], ['surveys.label', 'Rating wording', 'text'], ['surveys.mean', 'Weighted mean (out of 5)', 'number']] },
    ter: { title: 'Teaching Efficiency Rating', fields: [['ter.score', 'Average Rating (out of 100)', 'number'], ['ter.records', 'Faculty records', 'int']] },
    kpi: { title: 'University KPIs', fields: [['kpi.directions', 'Strategic directions', 'int'], ['kpi.kpis', 'KPIs monitored', 'int'], ['kpi.actuals', 'Yearly actuals recorded', 'int']] },
    finance: { title: 'Financial Performance', fields: [['finance.headline', 'Headline', 'text'], ['finance.low', 'Band low (%)', 'number'], ['finance.high', 'Band high (%)', 'number'], ['finance.series', 'Release rate per year, one "year: percent" per line', 'series']] },
    publications: { title: 'Publications', fields: [['publications.publications', 'Distinct publications', 'int'], ['publications.authors', 'Contributing authors', 'int'], ['publications.departments', 'Departments / laboratories', 'int'], ['publications.series', 'Publications per year (optional), one "year: count" per line. Leave empty to hide the chart.', 'series']] },
    licensure: { title: 'Licensure Performance', fields: [['licensure.programs', 'Programs with examination records', 'int'], ['licensure.periods', 'Matching examination periods', 'int'], ['licensure.firstTakers', 'First-time takers', 'int'], ['licensure.firstPassers', 'First-time passers', 'int'], ['licensure.overallTakers', 'Overall takers', 'int'], ['licensure.overallPassers', 'Overall passers', 'int']] },
    annual: { title: 'Annual Reports', fields: [['annual.note', 'Message shown on the card', 'text']] }
  };
  const getPath = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
  function setPath(object, path, value) { const keys = path.split('.'); const last = keys.pop(); keys.reduce((o, k) => o[k], object)[last] = value; }

  function parseSeries(text) {
    const rows = [];
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      const match = line.match(/^\s*(.+?)\s*[:=,\t ]\s*(-?\d+(?:[.,]\d+)?)\s*%?\s*$/);
      if (!match) throw new Error(`Could not read "${line.trim()}". Use the form "2024: 96.5".`);
      rows.push({ label: match[1], value: Number(match[2].replace(',', '.')) });
    }
    return rows;
  }

  async function save(next) {
    const response = await fetch('/home_api.php?action=save', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: next }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Could not save (${response.status})`);
    saved = merge(result.content);
    if (root?.querySelector('#hp-cards')) render();
  }

  function dialog(title, bodyHtml, onSave) {
    const el = document.createElement('dialog');
    el.className = 'hp-dialog';
    el.innerHTML = `<form method="dialog" novalidate><h2>${esc(title)}</h2><div class="hp-dialog-body">${bodyHtml}</div><p class="hp-dialog-error" role="alert" hidden></p>
      <div class="hp-dialog-actions"><button type="button" class="hp-btn hp-btn-outline" data-cancel>Cancel</button><button type="submit" class="hp-btn hp-btn-gold">Save changes</button></div></form>`;
    document.body.append(el);
    const error = el.querySelector('.hp-dialog-error');
    const close = () => { el.close(); el.remove(); };
    el.querySelector('[data-cancel]').addEventListener('click', close);
    el.addEventListener('cancel', event => { event.preventDefault(); close(); });
    el.querySelector('form').addEventListener('submit', async event => {
      event.preventDefault();
      error.hidden = true;
      const button = el.querySelector('[type="submit"]'); button.disabled = true;
      try { await onSave(el); close(); }
      catch (failure) { error.textContent = failure.message; error.hidden = false; button.disabled = false; }
    });
    el.showModal();
    el.querySelector('input, textarea')?.focus();
    return el;
  }

  function editCard(key) {
    const spec = SPECS[key];
    const body = spec.fields.map(([path, label, type, hint], index) => {
      const value = getPath(data, path);
      const id = `hp-f-${index}`;
      if (type === 'series') return `<label for="${id}">${esc(label)}</label><textarea id="${id}" data-path="${path}" data-type="series" rows="7">${esc(value.map(row => `${row.label}: ${row.value}`).join('\n'))}</textarea>`;
      return `<label for="${id}">${esc(label)}</label><input id="${id}" data-path="${path}" data-type="${type}" ${type === 'text' ? 'type="text"' : 'type="text" inputmode="decimal"'} value="${esc(value)}" ${hint ? `placeholder="${esc(hint)}"` : ''}>`;
    }).join('');
    dialog(`Edit ${spec.title}`, body, async el => {
      const next = clone(data);
      for (const field of el.querySelectorAll('[data-path]')) {
        const type = field.dataset.type, raw = field.value.trim();
        let value;
        if (type === 'text') value = raw;
        else if (type === 'series') value = parseSeries(field.value);
        else {
          value = Number(raw.replace(/,/g, ''));
          if (raw === '' || Number.isNaN(value)) throw new Error('Enter numbers only in the number fields.');
          if (type === 'int' && !Number.isInteger(value)) throw new Error('Use whole numbers for counts.');
        }
        setPath(next, field.dataset.path, value);
      }
      await save(next);
    });
  }

  function editPosts() {
    const rowHtml = post => `<div class="hp-post-row" data-row data-image="${esc(post.image || '')}"><label>Title<input type="text" maxlength="100" data-title value="${esc(post.title)}"></label>
      <label>Short description<textarea rows="2" maxlength="200" data-desc>${esc(post.desc)}</textarea></label>
      <label>Facebook post link<input type="text" data-href value="${esc(post.href)}" placeholder="https://www.facebook.com/share/p/..."></label><button type="button" class="hp-btn hp-btn-outline" data-remove>Remove</button></div>`;
    const el = dialog('Edit Posts', `<p class="hp-dialog-hint">Each card links to its Facebook post. Up to 6 posts. The picture of an existing card stays the same.</p><div data-rows>${data.posts.map(rowHtml).join('')}</div><button type="button" class="hp-btn hp-btn-outline" data-add>Add a post</button>`, async dialogEl => {
      const next = clone(data);
      next.posts = [...dialogEl.querySelectorAll('[data-row]')].map(row => {
        const href = row.querySelector('[data-href]').value.trim();
        if (!/^https:\/\/(www\.)?facebook\.com\//.test(href)) throw new Error('Each post needs a Facebook link starting with https://www.facebook.com/');
        return { title: row.querySelector('[data-title]').value.trim(), desc: row.querySelector('[data-desc]').value.trim(), image: row.dataset.image || '', href };
      });
      await save(next);
    });
    el.addEventListener('click', event => {
      const holder = el.querySelector('[data-rows]');
      if (event.target.closest('[data-remove]')) event.target.closest('[data-row]').remove();
      if (event.target.closest('[data-add]') && holder.children.length < 6) holder.insertAdjacentHTML('beforeend', rowHtml({ title: '', desc: '', image: '', href: '' }));
    });
  }

  async function resetAll() {
    if (!window.confirm('Put every homepage figure and post back to the original values?')) return;
    const response = await fetch('/home_api.php?action=reset', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) { window.alert('Could not reset the homepage figures.'); return; }
    saved = clone(DEFAULTS); render();
  }

  /* ---------- public entry ---------- */
  async function mount(rootEl, options) {
    root = rootEl; signedIn = Boolean(options?.signedIn); editMode = false; loaded = false; canEdit = false;
    render();
    if (root.dataset.hpBound) return load();
    root.dataset.hpBound = '1';
    root.addEventListener('click', event => {
      const edit = event.target.closest('[data-edit]');
      if (edit && canEdit && editMode) editCard(edit.dataset.edit);
      if (event.target.closest('#hp-edit-posts') && canEdit && editMode) editPosts();
      if (event.target.closest('#hp-edit-asof') && canEdit && editMode) editCard('asOf');
      if (event.target.closest('#hp-reset') && canEdit && editMode) resetAll();
      const mode = event.target.closest('#hp-mode button');
      if (mode) { editMode = mode.dataset.mode === 'edit'; render(); }
    });
    return load();
  }

  async function load() {
    const current = root.querySelector('#hp-cards');
    let result = {};
    try {
      const response = await fetch('/home_api.php?action=data', { credentials: 'same-origin', cache: 'no-store' });
      if (response.ok) result = await response.json();
    } catch (failure) { console.error('Homepage figures could not be loaded.', failure); }
    if (!current?.isConnected || current !== root?.querySelector('#hp-cards')) return;
    canEdit = Boolean(result.canEdit);
    saved = merge(result.content);
    live = result.summary || {};
    loaded = true;
    render();
  }

  function unmount() { charts.forEach(chart => chart.destroy()); charts = []; }
  window.OMEHome = { mount, unmount };
})();
