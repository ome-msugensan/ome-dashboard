/* Shared survey data, metrics and CSV import. Persistent data lives in MySQL. */
(function () {
  'use strict';

  const SQD = [
    { code: 'SQD0', short: 'Overall satisfaction', dim: 'Overall', en: 'I am satisfied with the service that I availed.', tl: 'Ako ay nasiyahan sa serbisyong aking natanggap.' },
    { code: 'SQD1', short: 'Reasonable time', dim: 'Responsiveness', en: 'I spent a reasonable amount of time for my transaction.', tl: 'Ako ay gumugol ng makatwirang oras para sa aking transaksiyon.' },
    { code: 'SQD2', short: 'Followed requirements', dim: 'Reliability', en: 'The office followed steps and requirements for service.', tl: 'Sinunod ng opisina ang itinakdang mga hakbang at mga kinakailangan sa serbisyo.' },
    { code: 'SQD3', short: 'Easy, simple steps', dim: 'Access & Facilities', en: 'The steps (including payment) I needed to do for my transaction were easy and simple.', tl: 'Madali at simple ang mga hakbang (kasama ang pagbabayad) na aking kinailangang gawin para sa aking transaksiyon.' },
    { code: 'SQD4', short: 'Information easy to find', dim: 'Communication', en: 'I easily found information about my transaction from the office or its website.', tl: 'Madali akong nakahanap ng impormasyon tungkol sa aking transaksiyon mula sa opisina o sa opisyal nitong website.' },
    { code: 'SQD5', short: 'Value for money', dim: 'Costs', en: 'The amount I paid for my transaction is value for money.', tl: 'Makatwiran ang halagang aking binayaran para sa aking transaksiyon.' },
    { code: 'SQD6', short: 'Fair to everyone', dim: 'Integrity', en: 'I feel the office was fair to everyone during my transaction.', tl: 'Naniniwala ako na naging patas ang opisina sa lahat sa proseso ng aking transaksiyon.' },
    { code: 'SQD7', short: 'Courteous, helpful staff', dim: 'Assurance', en: 'I was treated courteously by the staff, and (if asked for help) the staff was helpful.', tl: 'Magalang at matulungin ang mga kawani ng opisina sa aking transaksiyon.' },
    { code: 'SQD8', short: 'Got what I needed', dim: 'Outcome', en: 'I got what I needed from the service provider / office, or (if denied) denial of request was sufficiently explained to me.', tl: 'Nakuha ko ang aking kailangan mula sa opisina, o kung hindi man, ito ay naipaliwanag nang malinaw sa akin.' },
    { code: 'SQD9', short: 'Adequate facilities', dim: 'Facilities', en: 'The office facilities, equipment, and related resources available were adequate for my transaction.', tl: 'Ang mga pasilidad, kagamitan, at iba pang kinakailangang resources ng opisina ay sapat para sa aking transaksiyon.' },
    { code: 'SQD10', short: 'Clean, well-maintained', dim: 'Cleanliness', en: 'The office was clean and well-maintained.', tl: 'Malinis at maayos ang kalagayan ng opisina.' }
  ];

  // Keyword rules for grouping free-text comments (English + Filipino).
  const THEMES = [
    { id: 'time', label: 'Waiting time & speed', concern: true, re: /\b(wait|waiting|queue|line|slow|fast|faster|quick|delay|delayed|long|time|matagal|tagal|pila|bilis|bagal)\b/i },
    { id: 'staff', label: 'Staff courtesy & attitude', concern: true, re: /\b(staff|rude|attitude|polite|courteous|approachable|friendly|kind|respect|personnel|employee|mabait|bastos|masungit|sungit|magalang|accommodat\w*)\b/i },
    { id: 'facilities', label: 'Facilities & equipment', concern: true, re: /\b(facilit\w*|aircon|air\s?con|chair|chairs|room|space|equipment|computer|wifi|wi-fi|internet|ventilation|electric\w*|fan|building|init|upuan)\b/i },
    { id: 'clean', label: 'Cleanliness', concern: true, re: /\b(clean\w*|dirty|cr|comfort room|restroom|toilet|linis|malinis|marumi|trash|garbage)\b/i },
    { id: 'info', label: 'Information & communication', concern: true, re: /\b(inform\w*|announce\w*|signage|sign|posted|website|page|update\w*|communicat\w*|respond\w*|reply|replies|message|clear|clarity|instruction\w*|guide)\b/i },
    { id: 'process', label: 'Process & requirements', concern: true, re: /\b(process\w*|requirement\w*|procedure\w*|steps|document\w*|form|forms|system|online|digital|paperwork|transaction\w*)\b/i },
    { id: 'praise', label: 'Appreciation & praise', concern: false, re: /\b(thank\w*|good|great|keep it up|keep up|excellent|satisf\w*|salamat|mahusay|maayos|nice|well done|helpful|amazing|best|galing)\b/i }
  ];

  const DEFAULT_SETTINGS = {
    periodType: 'month',      // month | quarter | year
    target: 80,               // CSS score (%) target used to flag "needs improvement"; 80% = weighted mean 4.00
    minResponses: 10,         // minimum responses before an office is ranked
    bands: [                  // rating scale: lower bound of the weighted mean (1-5), label
      { min: 4.21, label: 'Outstanding' },
      { min: 3.41, label: 'Very Satisfactory' },
      { min: 2.61, label: 'Satisfactory' },
      { min: 1.81, label: 'Fair' },
      { min: 1, label: 'Poor' }
    ],
    aliases: {}               // office name -> reporting name
  };

  let scope = '';
  let user = window.OME_BOOTSTRAP?.user || null;
  let requests = new Map();
  const chartCleanups = new Set();
  const UNIT_COLS = 15; // export columns P..AD hold the sub-office answer of form sections 1..15

  let state = window.OME_BOOTSTRAP || {};
  async function request(path, method = 'GET', body) {
    const res = await fetch(path, {
      method, credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }
  async function mutate(path, method, body) {
    const result = await request(path, method, body);
    const current = state;
    requests = new Map();
    try {
      if (scope) {
        const refreshed = Store.loadSurvey(scope);
        const next = await refreshed;
        if (state === current && requests.get(scope) === refreshed) Store.useSurvey(next);
      }
    } catch (error) {
      console.error('Saved, but could not refresh the latest data:', error);
      if (state === current) setTimeout(() => window.dispatchEvent(new Event('ome:survey-refresh')), 0);
    }
    return result;
  }

  const Store = {
    SQD, THEMES,
    get form() { return state.form; },
    get lists() { return state.lists; },
    get structure() { return state.form?.structure || []; },
    get hierarchy() { return Object.fromEntries(this.structure.map(item => [item.office, item.units])); },
    unitKind(office) { return this.structure.find(item => item.office === office)?.unitKind; },
    setUser(value) { user = value; },
    loadSurvey(key) {
      const cache = requests;
      if (!cache.has(key)) {
        const loading = request('/api.php?action=bootstrap&scope=' + encodeURIComponent(key)).then(data => ({ scope: key, data }));
        cache.set(key, loading);
        loading.catch(() => cache.delete(key));
      }
      return cache.get(key);
    },
    useSurvey(loaded) { scope = loaded.scope; state = loaded.data; },
    clearSurveyCache() { requests.clear(); },
    get settings() { return Object.assign({}, DEFAULT_SETTINGS, state.settings || {}); },
    get authenticated() { return user?.role === 'admin'; },
    get user() { return user; },
    async login(email, password) { return mutate('/api.php?action=login', 'POST', { email, password }); },
    async logout() { return mutate('/api.php?action=logout', 'POST'); },
    async respondentDetails(offset = 0) { return request('/api.php?action=respondents&offset=' + offset); },
    async saveSettings(s) { return mutate('/api.php?action=save-settings', 'POST', s); },
    async resetSettings() { return mutate('/api.php?action=reset-settings', 'POST'); },

    surveyCounts() { return state.counts || { base: 0, submissions: 0 }; },
    surveyOffices() { return state.offices || []; },
    async surveyValidation() { return this.applyAliases((await request('/api.php?action=survey-validation')).rows); },
    async siteSubmissions() { return (await request('/api.php?action=site-submissions')).rows; },
    applyAliases(rows) {
      const aliases = this.settings.aliases;
      return rows.map(row => Object.hasOwn(aliases, row.office) && aliases[row.office] ?
        { ...row, office: aliases[row.office], originalOffice: row.office } : row);
    },
    all() { return this.applyAliases(state.groups || [...(state.baseRows || []), ...(state.submissions || [])]); },
    async addSubmission(rec) { return mutate('/api.php?action=submissions', 'POST', rec); },
    async replaceImported(rows, meta) { return mutate('/api.php?action=import', 'POST', { rows, source: meta.source }); },
    importMeta() { return state.importMeta || {}; },
    clientsServed() { return state.served || {}; },
    async setServed(key, n) { const [office, period] = key.split('||'); return mutate('/api.php?action=served', 'POST', { office, period, clients: n }); },
    findings() { return state.findings || []; },
    async addFinding(f) { return mutate('/api.php?action=findings', 'POST', f); },
    async removeFinding(id) { return mutate('/api.php?action=delete-finding&id=' + encodeURIComponent(id), 'POST'); }
  };

  /* ---------- Periods ---------- */
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function periodKey(date, type) {
    const y = date.slice(0, 4), m = +date.slice(5, 7);
    if (type === 'year') return y;
    if (type === 'quarter') return y + '-Q' + Math.ceil(m / 3);
    return date.slice(0, 7);
  }
  function periodLabel(key) {
    if (/^\d{4}-\d{2}$/.test(key)) return MONTHS[+key.slice(5) - 1] + ' ' + key.slice(0, 4);
    if (/Q/.test(key)) return key.slice(5) + ' ' + key.slice(0, 4);
    return key;
  }

  /* ---------- Metrics ----------
   * Weighted mean = Σ(f × r) / N: each rating r (1-5) times how many clients gave it (f),
   * divided by the number of ratings N (N/A excluded). CSS score (%) = weighted mean ÷ 5 × 100.
   * The overall score uses SQD1-SQD10; SQD0 ("I am satisfied…") is reported on its own. */
  const countResponses = rows => rows.reduce((count, row) => count + (row.count ?? 1), 0);

  function summarize(rows) {
    const items = SQD.map(() => ({ counts: [0, 0, 0, 0, 0, 0], n: 0, sum: 0 })); // counts[0] = N/A
    for (const r of rows) {
      if (r.ratings) r.ratings.forEach((counts, i) => counts.forEach((n, value) => { items[i].counts[value] += n; }));
      else r.sqd.forEach((value, i) => { items[i].counts[value]++; });
    }
    for (const item of items) {
      item.n = item.counts.slice(1).reduce((n, count) => n + count, 0);
      item.sum = item.counts.reduce((sum, count, value) => sum + count * value, 0);
    }
    const scored = items.slice(1);
    const allN = scored.reduce((n, item) => n + item.n, 0);
    const allSum = scored.reduce((sum, item) => sum + item.sum, 0);
    const satBase = items[0].n;
    const satClients = items[0].counts[4] + items[0].counts[5];
    items.forEach(it => { it.mean = it.n ? it.sum / it.n : null; it.pct = it.n ? it.mean / 5 * 100 : null; });
    const mean = allN ? allSum / allN : null;
    return {
      n: countResponses(rows), items,
      mean,                                        // overall weighted mean of SQD1-SQD10, 1-5
      css: mean == null ? null : mean / 5 * 100,   // CSS score: weighted mean as a percentage
      satisfiedPct: satBase ? satClients / satBase * 100 : null // % of clients who agreed with SQD0
    };
  }

  // Rating label for a CSS score. Bands hold weighted-mean lower bounds (1-5), compared at the
  // two decimals reports show; bands saved before the switch held % bounds and still work.
  function band(pct) {
    if (pct == null) return { label: 'No data', cls: 'neutral' };
    const s = Store.settings;
    const onMean = s.bands.every(b => b.min <= 5);
    const value = onMean ? Math.round(pct / 20 * 100) / 100 : pct;
    const b = s.bands.find(b => value >= b.min) || s.bands[s.bands.length - 1];
    const cls = pct >= s.target ? 'good' : pct >= s.target - 10 ? 'warn' : 'bad';
    return { label: b.label, cls };
  }

  function groupBy(rows, fn) {
    const m = new Map();
    for (const r of rows) { const k = fn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    return m;
  }

  function filterRows(rows, f) {
    return rows.filter(r =>
      (!f.office || r.office === f.office) &&
      (!f.unit || r.unit === f.unit) &&
      (!f.type || r.type === f.type) &&
      (!f.period || periodKey(r.date, f.periodType || Store.settings.periodType) === f.period));
  }

  function periodsOf(rows, type) {
    return [...new Set(rows.map(r => periodKey(r.date, type)))].sort();
  }

  function themesOf(text) {
    return THEMES.filter(t => t.re.test(text)).map(t => t.id);
  }

  function commentsWithThemes(rows) {
    return rows.filter(r => r.comment).map(r => {
      const rated = r.sqd.filter(v => v > 0);
      const avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
      return { r, avg, themes: themesOf(r.comment), negative: avg != null && avg < 3.5 };
    });
  }

  /* ---------- CSV import (Google Forms export) ---------- */
  function parseCSV(text) {
    const rows = []; let row = [], field = '', i = 0, q = false;
    text = text.replace(/^﻿/, '');
    while (i < text.length) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
      i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter(r => r.some(x => x.trim() !== ''));
  }

  // Converts a Forms CSV into anonymized records and a validation report.
  // Names, contact numbers, e-mails and staff names are discarded here.
  function importForms(text) {
    const table = parseCSV(text);
    const header = table[0] || [];
    const body = table.slice(1);
    const issues = { badDate: 0, missingRatings: 0, outOfRange: 0, duplicates: 0, routed: 0, unknownOffice: [], wrongColumns: header.length < 42 };
    if (issues.wrongColumns) return { rows: [], issues, total: body.length, header };
    const seen = new Set(), out = [];
    const struct = Store.structure;
    body.forEach((x, idx) => {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec((x[0] || '').trim());
      if (!m) { issues.badDate++; return; }
      const date = `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
      const label = (x[1] || '').trim();
      const k = struct.findIndex(s => s.label === label || s.office === label.replace(/\s*\(.*\)\s*$/, ''));
      const office = k >= 0 ? struct[k].office : label;
      if (k < 0 && !issues.unknownOffice.includes(office)) issues.unknownOffice.push(office);
      const dupKey = [(x[0] || '').trim(), (x[9] || '').trim().toLowerCase(), office].join('|');
      if (seen.has(dupKey)) { issues.duplicates++; return; }
      seen.add(dupKey);
      // The unit is the answer in this office's own section; answers in other sections come from form routing.
      const unit = k >= 0 && k < UNIT_COLS ? (x[15 + k] || '').trim() : '';
      let routed = false;
      for (let i = 0; i < UNIT_COLS; i++) if (i !== k && (x[15 + i] || '').trim()) routed = true;
      if (routed) issues.routed++;
      const raw = x.slice(30, 41).map(v => (v || '').trim());
      if (raw.some(v => v && !/^[1-5]$/.test(v))) issues.outOfRange++;
      if (raw.some(v => !v)) issues.missingRatings++;
      let comment = (x[41] || '').trim();
      if (comment.length < 4 || /^(none|n\/?a|wala( po)?|nothing|none so far|no comments?)\.?$/i.test(comment)) comment = '';
      comment = comment.replace(/\S+@\S+/g, '[email removed]').replace(/(\+?63|0)9\d{9}/g, '[number removed]');
      const ix = (list, v) => list.indexOf((v || '').trim());
      out.push({
        id: 'i' + idx, date, office, unit, gender: (x[6] || '').trim(), type: (x[7] || '').trim(),
        cc1: ix(Store.lists.cc1, x[10]), cc2: ix(Store.lists.cc2, x[11]), cc3: ix(Store.lists.cc3, x[12]),
        sqd: raw.map(v => /^[1-5]$/.test(v) ? +v : 0), comment, routed, source: 'import'
      });
    });
    return { rows: out, issues, total: body.length, header };
  }

  /* ---------- Helpers ---------- */
  const fmt = {
    pct: v => v == null ? '–' : v.toFixed(1) + '%',
    num: v => v == null ? '–' : v.toLocaleString(),
    score: v => v == null ? '–' : v.toFixed(2)
  };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function downloadText(name, text, type) {
    const blob = new Blob([text], { type: type || 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function toCSV(rows) {
    return rows.map(r => r.map(v => /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',')).join('\n');
  }

  function chartData(canvas, { labels, datasets }, title) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', title);
    const table = document.createElement('details');
    table.className = 'ome-chart-data';
    table.innerHTML = `<summary>View chart data</summary><div class="table-wrap"><table>
      <caption>${esc(title)}</caption><thead><tr><th scope="col">Category</th>${datasets.map(series => `<th scope="col">${esc(series.label || 'Value')}</th>`).join('')}</tr></thead>
      <tbody>${labels.map((label, i) => `<tr><th scope="row">${esc(label)}</th>${datasets.map(series => `<td>${esc(series.data[i] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    canvas.parentElement.after(table);
    if (!window.Chart) { canvas.parentElement.hidden = true; table.open = true; }
  }

  function readFilters(defaults) {
    const params = new URLSearchParams(location.hash.split('?')[1]);
    return Object.fromEntries(Object.entries(defaults).map(([key, value]) => [key, params.get(key) ?? value]));
  }

  function writeFilters(values) {
    const [route, query] = location.hash.split('?');
    const params = new URLSearchParams(query);
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const next = params.size ? route + '?' + params : route;
    if (next !== location.hash) history.replaceState(history.state, '', next);
  }

  window.OME = { Store, SQD, THEMES, views: {}, summarize, countResponses, chartData, readFilters, writeFilters,
    addChartCleanup: cleanup => chartCleanups.add(cleanup), clearCharts: () => chartCleanups.forEach(cleanup => cleanup()), band, groupBy, filterRows, periodsOf, periodKey, periodLabel, themesOf, commentsWithThemes, importForms, fmt, esc, downloadText, toCSV };
})();
