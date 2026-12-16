/* Independent OME licensure dashboard, topnotchers, and administration. */
(function () {
  'use strict';
  const O = window.OME;
  const esc = O.esc;
  const collegeColors = {
    'College of Agriculture': '#16642C',
    'College of Business Administration and Accountancy': '#A36B00',
    'College of Education': '#201287',
    'College of Engineering': '#D45B00',
    'College of Fisheries and Aquatic Sciences': '#007EAF',
    'College of Health Sciences': '#A22B88',
    'College of Law': '#5300A0',
    'College of Medicine': '#52606D',
    'College of Natural Sciences and Mathematics': '#581017',
    'College of Social Sciences and Humanities': '#B50916',
    'Institute of Islamic, Arabic, and International Studies': '#730D19'
  };
  function collegeColor(name) {
    const normalized = String(name || '').trim().toLowerCase();
    const match = Object.keys(collegeColors).find(college => college.toLowerCase() === normalized);
    return match ? collegeColors[match] : '#52606D';
  }
  const state = { data: null, program: '', year: '', from: '', to: '', dateWarning: '', taker: 'Both', metric: 'rate', chartLimit: 'all', topProgram: '', topPeriod: '', topYear: '', topName: '', topSort: 'date', topPage: 1, search: '', notice: '', noticeError: false };
  let loadToken = 0;
  let charts = [];
  function clearLicensureCharts() { charts.forEach(chart => chart.destroy()); charts = []; }
  O.addChartCleanup(() => { loadToken++; clearLicensureCharts(); });

  async function request(action, body) {
    const response = await fetch('licensure_api.php?action=' + encodeURIComponent(action), {
      method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let data;try { data=await response.json(); } catch (_) { throw new Error(body===undefined?'The server returned an unexpected response. Please retry.':'The server did not confirm whether the change was saved. Check the data before retrying.'); }
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    if(data.audit_warning)state.auditWarning=data.audit_warning;
    return data;
  }
  async function refresh() { state.data = await request('data'); return state.data; }
  function num(value) { return Number(value || 0); }
  function periodBounds(period) {
    if (!period) return null;
    const match = /(?:^|\s)((?:19|20)\d{2})$/.exec(period.exam_period_label);
    if (!match) return null;
    const months = ['jan january', 'feb february', 'mar march', 'apr april', 'may', 'jun june',
      'jul july', 'aug august', 'sep sept september', 'oct october', 'nov november', 'dec december'];
    const words = period.exam_period_label.slice(0, match.index).toLowerCase().match(/[a-z]+/g) || [];
    const found=words.map(word => months.findIndex(names => names.split(' ').includes(word))).filter(index=>index>=0);
    if(!found.length)return null;
    return {from:Date.UTC(Number(match[1]),Math.min(...found),1),to:Date.UTC(Number(match[1]),Math.max(...found),1)};
  }
  function dateOf(period) { return periodBounds(period)?.from ?? 0; }
  function monthValue(value) { const [year,month]=value.split('-').map(Number);return Date.UTC(year,month-1,1); }
  function periodName(id) { return state.data.periods.find(p => num(p.period_id) === num(id))?.exam_period_label || ''; }
  function program(id) { return state.data.programs.find(p => num(p.program_id) === num(id)); }
  function examinationName(id) {
    const item = program(id);
    return item?.exam_title?.trim() || item?.program_name || 'Examination unavailable';
  }
  function period(id) { return state.data.periods.find(p => num(p.period_id) === num(id)); }
  function results(id) { return state.data.results.filter(r => num(r.period_id) === num(id)); }
  function topnotchers(id) { return state.data.topnotchers.filter(t => num(t.period_id) === num(id)); }
  function topnotchersForReview(id) { return topnotchers(id).map(t=>t.full_name); }
  function result(id, group, taker) { return results(id).find(r => r.group_type === group && r.taker_type === taker); }
  function hasNumber(value) { return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)); }
  function rateValue(row) { return hasNumber(row?.takers) && Number(row.takers)>0 && hasNumber(row?.rate) ? Number(row.rate) : null; }
  function rate(row) { const value=rateValue(row); return value===null ? (hasNumber(row?.takers)&&Number(row.takers)===0?'No takers':'—') : value.toFixed(2)+'%'; }
  function resultValue(row,metric) { if(metric==='rate')return rate(row);return hasNumber(row?.[metric]) ? Number(row[metric]).toLocaleString() : '—'; }
  function countText(row) { return hasNumber(row?.passers)&&hasNumber(row?.takers) ? `${Number(row.passers)} of ${Number(row.takers)} passers` : 'Counts unavailable'; }
  function nav() { const route=location.hash.split('?')[0];return `<nav class="lic-subnav" aria-label="Licensure pages">${[['#/licensure','Performance Dashboard'],['#/licensure-topnotchers','Topnotchers'],...(state.data?.authenticated?[['#/licensure-manage','Manage Data']]:[])].map(([href,label])=>`<a href="${href}" ${route===href?'aria-current="page"':''}>${label}</a>`).join('')}</nav>`; }
  function options(items, value, label, selected, allLabel) {
    return (allLabel === undefined ? '' : `<option value="">${esc(allLabel)}</option>`) + items.map(item =>
      `<option value="${esc(value(item))}" ${String(value(item)) === String(selected) ? 'selected' : ''}>${esc(label(item))}</option>`).join('');
  }
  function head(title, subtitle, action = '') {
    return `<div class="section-head lic-page-head"><div><span class="lic-head-eyebrow">Office of Monitoring and Evaluation · Licensure</span><h2>${title}</h2><p class="muted">${subtitle}</p></div>${action ? `<div class="lic-head-action">${action}</div>` : ''}</div>${nav()}`;
  }
  function setNotice(message, isError = false) { state.notice = message+(state.auditWarning?' '+state.auditWarning:''); state.noticeError = isError||!!state.auditWarning;state.auditWarning=''; }
  function feedback() { return state.notice ? `<p class="lic-feedback${state.noticeError ? ' is-error' : ''}" role="${state.noticeError ? 'alert' : 'status'}">${esc(state.notice)}</p>` : ''; }
  function renderAndFocus(root, render, selector) {
    setNotice('');
    render(root);
    root.querySelector(selector)?.focus({ preventScroll: true });
  }
  function table(headers, rows, empty, caption) {
    return `<div class="lic-table-wrap" role="region" aria-label="${esc(caption)}" tabindex="0"><p class="lic-scroll-hint" aria-hidden="true">Scroll sideways to see all columns.</p><table class="lic-table"><caption class="sr-only">${esc(caption)}</caption><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}" class="lic-empty">${empty}</td></tr>`}</tbody></table></div>`;
  }
  function errorPage(root, error) {
    root.innerHTML = `${head('Licensure Data Unavailable', 'The survey remains available while this section is being set up.')}<div class="card"><p role="alert">${esc(error.message)}</p><p class="muted small">Install the licensure tables in the OME database, then import the four licensure tables from PAPs.</p><button class="btn" id="lic-retry">Try again</button></div>`;
    root.querySelector('#lic-retry').onclick = () => renderCurrent(root);
  }
  async function loadPage(root, render) {
    const token = ++loadToken;
    setNotice('');
    root.innerHTML = '<div class="card" role="status">Loading licensure data…</div>';
    try {
      await refresh();
      if (token !== loadToken || root !== document.getElementById('view')) return;
      render(root);
    } catch (error) { if (token === loadToken) errorPage(root, error); }
  }
  function renderCurrent(root) {
    const route = location.hash.split('?')[0];
    if (route === '#/licensure-topnotchers') loadPage(root, renderTopnotchers);
    else if (route === '#/licensure-manage') loadPage(root, renderManage);
    else loadPage(root, renderDashboard);
  }
  const dashboardFilters = { program: '', year: '', from: '', to: '', taker: 'Both', metric: 'rate', chartLimit: 'all' };
  function loadDashboard(root) {
    const params = O.readFilters(dashboardFilters);
    if (!['Both', 'First', 'Overall'].includes(params.taker)) params.taker = 'Both';
    if (!['rate', 'passers', 'takers'].includes(params.metric)) params.metric = 'rate';
    if (!['all', '5', '10'].includes(params.chartLimit)) params.chartLimit = 'all';
    if (!/^\d{4}$/.test(params.year)) params.year = '';
    for (const key of ['from', 'to']) if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(params[key])) params[key] = '';
    if (params.from && params.to && params.from > params.to) { params.from = ''; params.to = ''; }
    Object.assign(state, params, { dateWarning: '' });
    return loadPage(root, renderDashboard);
  }
  function dashboardPeriods() {
    const active = state.data.programs.filter(p => p.status === 'Active' || String(p.program_id)===state.program);
    const selected = state.program === 'all' ? 'all' : active.some(p => String(p.program_id) === state.program) ? state.program : String(active[0]?.program_id || '');
    state.program = selected;
    const activeIds = new Set(active.map(p => String(p.program_id)));
    return state.data.periods.filter(p => {const bounds=periodBounds(p);return (selected === 'all' ? activeIds.has(String(p.program_id)) : String(p.program_id) === selected) &&
      (!state.year || (p.exam_period_label || '').endsWith(state.year)) &&
      (!state.from || (bounds && bounds.to >= monthValue(state.from))) &&
      (!state.to || (bounds && bounds.from <= monthValue(state.to)));}).sort((a, b) => dateOf(a) - dateOf(b));
  }
  function dashboardSummary(periods) {
    const latest=periods[periods.length-1];if(!latest)return '<section class="lic-summary-empty">No examination periods match the selected filters.</section>';
    const types=state.taker==='Both'?['First','Overall']:[state.taker];
    return `<section class="lic-summary" aria-label="Latest examination summary"><div class="lic-summary-card"><span>Latest examination</span><strong>${esc(latest.exam_period_label)}</strong><small>${esc(examinationName(latest.program_id))}</small></div>${types.map(type=>{const m=result(latest.period_id,'MSU',type),n=result(latest.period_id,'National',type),a=rateValue(m),b=rateValue(n),diff=a===null||b===null?'—':`${a-b>=0?'+':''}${(a-b).toFixed(2)} pp`;return `<div class="lic-summary-card"><span>${type==='First'?'First-time':'Overall'} · MSU-GSC</span><strong>${rate(m)}</strong><small>${countText(m)}</small></div><div class="lic-summary-card"><span>${type==='First'?'First-time':'Overall'} · National</span><strong>${rate(n)}</strong><small>${countText(n)} · Difference: ${diff}</small></div>`;}).join('')}</section>`;
  }
  function allProgramsDashboard(periods) {
    const types = state.taker === 'Both' ? ['First', 'Overall'] : [state.taker];
    const latest = new Map();
    periods.forEach(p => {
      if (!periodBounds(p)) return;
      const key = String(p.program_id), previous = latest.get(key);
      if (!previous || dateOf(p) > dateOf(previous) || (dateOf(p) === dateOf(previous) && num(p.period_id) > num(previous.period_id))) latest.set(key, p);
    });
    const sorted = [...latest.values()].sort((a,b) => examinationName(a.program_id).localeCompare(examinationName(b.program_id)));
    const typeName = type => type === 'First' ? 'First-time' : 'Overall';
    const totalCards = types.map(type => {
      const available = periods.map(p => result(p.period_id, 'MSU', type)).filter(r => hasNumber(r?.takers) && hasNumber(r?.passers));
      const sum = field => available.reduce((total, r) => total + Number(r[field]), 0).toLocaleString();
      return `<div class="lic-summary-card"><span>${typeName(type)} · MSU-GSC takers</span><strong>${available.length ? sum('takers') : '—'}</strong><small>${available.length} of ${periods.length} periods with complete counts</small></div><div class="lic-summary-card"><span>${typeName(type)} · MSU-GSC passers</span><strong>${available.length ? sum('passers') : '—'}</strong><small>Across periods with complete counts</small></div>`;
    }).join('');
    const charts = types.map(type => `<section class="lic-all-group"><h4>${typeName(type)} Passing Rates</h4>${sorted.length ? sorted.map(p => {
      const course=program(p.program_id), msu=rateValue(result(p.period_id,'MSU',type)), national=rateValue(result(p.period_id,'National',type));
      const bar=(label,value,color)=>`<div class="lic-all-bar-row"><span>${label}</span><span class="lic-all-track" aria-hidden="true"><span style="width:${value ?? 0}%;background:${color}"></span></span><strong>${value === null ? 'Not available' : value.toFixed(2)+'%'}</strong></div>`;
      return `<div class="lic-all-program"><div><strong>${esc(examinationName(p.program_id))}</strong><span class="lic-sub">${esc(p.exam_period_label)}</span></div><div>${bar('MSU-GSC',msu,collegeColor(course?.college))}${bar('National',national,'#b87900')}</div></div>`;
    }).join('') : '<p class="lic-empty">No dated examination periods match these filters.</p>'}</section>`).join('');
    const rows = [...periods].reverse().flatMap(p => types.map(type => {
      const m=result(p.period_id,'MSU',type),n=result(p.period_id,'National',type);
      return `<tr><th scope="row">${esc(examinationName(p.program_id))}</th><td>${esc(p.exam_period_label)}</td><td>${typeName(type)}</td><td class="lic-rate">${hasNumber(m?.takers) ? num(m.takers) : '—'}</td><td class="lic-rate">${hasNumber(m?.passers) ? num(m.passers) : '—'}</td><td class="lic-rate">${rate(m)}</td><td class="lic-rate">${hasNumber(n?.takers) ? num(n.takers) : '—'}</td><td class="lic-rate">${hasNumber(n?.passers) ? num(n.passers) : '—'}</td><td class="lic-rate">${rate(n)}</td></tr>`;
    })).join('');
    return `<section class="lic-summary" aria-label="Selected examination summary"><div class="lic-summary-card"><span>Licensure Examinations with Records</span><strong>${new Set(periods.map(p=>String(p.program_id))).size}</strong><small>${periods.length} matching examination periods</small></div>${totalCards}</section><section class="card lic-panel lic-all-comparison"><div class="lic-panel-head"><div><h3>Licensure Examination Comparison</h3><p class="muted small">Latest dated examination period for each licensure examination within the applied filters. Examination dates can differ; bars use a 0–100% scale. MSU-GSC bars use the assigned college color.</p><p class="muted small">Periods without an identifiable exam date are excluded from this chart but remain in the detailed table.</p></div></div>${charts}</section><section class="card lic-panel lic-detail-panel"><div class="lic-panel-head"><div><span class="lic-eyebrow">Examination records</span><h3>Detailed Examination Results</h3><p class="muted small">All matching periods. First-time and overall counts overlap and are shown separately.</p></div><span class="lic-count-pill">${periods.length} period${periods.length === 1 ? '' : 's'}</span></div>${table(['Licensure Examination','Exam Period','Taker Type','MSU Takers','MSU Passers','MSU Rate','National Takers','National Passers','National Rate'],rows,'No examination periods match these filters.','All licensure examination results')}</section>`;
  }
  function renderDashboard(root) {
    const periods = dashboardPeriods();
    O.writeFilters(Object.fromEntries(Object.entries(dashboardFilters).map(([key, initial]) => [key, state[key] === initial ? '' : state[key]])));
    const chartPeriods=state.chartLimit==='all'?periods:periods.slice(-Number(state.chartLimit));
    const current = program(state.program);
    const years = [...new Set(state.data.periods.map(p => (p.exam_period_label || '').slice(-4)))].filter(y => /^\d{4}$/.test(y)).sort().reverse();
    root.innerHTML = `${head('Licensure Performance Dashboard', 'Compare MSU-GSC and national examination results across reporting periods.', state.data.authenticated ? '<a class="btn ghost" href="#/licensure-manage">Manage data</a>' : '')}
      <section class="ome-filter-panel" data-lic-dashboard-filters aria-label="Licensure filters"><div class="ome-filter-fields">
        <label>Licensure Examinations<select id="lic-program">${options(state.data.programs.filter(p => p.status === 'Active'||String(p.program_id)===state.program), p => p.program_id, p => examinationName(p.program_id), state.program, 'All licensure examinations').replace('value=""', 'value="all"' + (state.program === 'all' ? ' selected' : ''))}</select></label>
        <label>Exam year<select id="lic-year">${options(years, y => y, y => y, state.year, 'All years')}</select></label>
      </div>${OMEUI.moreFilters(`
        <label>From month<input id="lic-from" type="month" value="${esc(state.from)}"></label>
        <label>To month<input id="lic-to" type="month" value="${esc(state.to)}"></label>
        <label>Taker type<select id="lic-taker"><option value="Both" ${state.taker === 'Both' ? 'selected' : ''}>First-time and overall</option><option value="First" ${state.taker === 'First' ? 'selected' : ''}>First-time</option><option value="Overall" ${state.taker === 'Overall' ? 'selected' : ''}>Overall</option></select></label>`, Boolean(state.from || state.to || state.taker !== 'Both'))}
        <div class="ome-filter-actions"><button class="btn" id="lic-apply" type="button">Apply filters</button><button class="btn subtle" id="lic-clear" type="button">Clear filters</button>
        <button class="btn ghost" id="lic-export" type="button">Export data</button></div>
      ${OMEUI.context(`${periods.length} exam period${periods.length === 1 ? '' : 's'}`, [state.year || 'All years', state.program === 'all' ? 'All licensure examinations' : examinationName(state.program), state.from || state.to ? `${state.from ? O.periodLabel(state.from) : 'Earliest'} to ${state.to ? O.periodLabel(state.to) : 'Latest'}` : '', state.taker === 'Both' ? 'First-time and overall' : typeName(state.taker)])}<p class="lic-filter-error" id="lic-date-error" role="status" ${state.dateWarning ? '' : 'hidden'}>${esc(state.dateWarning)}</p></section>
      ${state.program === 'all' ? allProgramsDashboard(periods) : `${dashboardSummary(periods)}<section class="card lic-panel"><div class="lic-panel-head"><div><h3>Performance Trend</h3><p class="muted small">${esc(examinationName(state.program))} · oldest to latest · showing ${chartPeriods.length} of ${periods.length} periods</p><p class="muted small">Larger points indicate topnotchers. Select a point or use the table to view them. The table includes all filtered periods.</p></div><label>View by <select id="lic-metric"><option value="rate" ${state.metric === 'rate' ? 'selected' : ''}>Passing rate (%)</option><option value="passers" ${state.metric === 'passers' ? 'selected' : ''}>Passers</option><option value="takers" ${state.metric === 'takers' ? 'selected' : ''}>Takers</option></select></label><label>Chart periods<select id="lic-chart-limit"><option value="all" ${state.chartLimit==='all'?'selected':''}>All filtered periods</option><option value="5" ${state.chartLimit==='5'?'selected':''}>Latest 5</option><option value="10" ${state.chartLimit==='10'?'selected':''}>Latest 10</option></select></label></div>
        ${periods.length ? (state.metric === 'rate' ? `<div class="lic-chart-pair">${state.taker !== 'Overall' ? '<section class="lic-trend-group"><h4>First-Time Passing Rate</h4><div class="lic-chart"><canvas id="lic-chart-first" role="img" aria-label="MSU-GSC and national first-time passing rates by exam period"></canvas></div></section>' : ''}${state.taker !== 'First' ? '<section class="lic-trend-group"><h4>Overall Passing Rate</h4><div class="lic-chart"><canvas id="lic-chart-overall" role="img" aria-label="MSU-GSC and national overall passing rates by exam period"></canvas></div></section>' : ''}</div>` : `<div class="lic-chart-pair"><p class="lic-chart-scale-note">Each chart uses its own vertical scale. Counts are shown for the selected taker type.</p><section class="lic-trend-group"><h4>MSU-GSC ${state.metric === 'passers' ? 'Passers' : 'Takers'}</h4><div class="lic-chart"><canvas id="lic-chart-msu" role="img" aria-label="MSU-GSC ${state.metric} by exam period"></canvas></div></section><section class="lic-trend-group"><h4>National ${state.metric === 'passers' ? 'Passers' : 'Takers'}</h4><div class="lic-chart"><canvas id="lic-chart-national" role="img" aria-label="National ${state.metric} by exam period"></canvas></div></section></div>`) : '<p class="lic-empty">No exam periods match these filters.</p>'}
      </section>
      <section class="card lic-panel lic-detail-panel"><div class="lic-panel-head"><div><span class="lic-eyebrow">Examination records</span><h3>Detailed Examination Results</h3><p class="muted small">${esc(examinationName(state.program))} · ${state.metric==='rate'?'Passing rates':state.metric==='passers'?'Passers':'Takers'} · Difference is in percentage points</p></div><span class="lic-count-pill">${periods.length} period${periods.length === 1 ? '' : 's'}</span></div>
        ${table(['Exam Period', 'MSU First-Time', 'National First-Time', 'First-Time Difference', 'MSU Overall', 'National Overall', 'Overall Difference', 'Topnotchers'], [...periods].reverse().map(p => {const mf=result(p.period_id,'MSU','First'),nf=result(p.period_id,'National','First'),mo=result(p.period_id,'MSU','Overall'),no=result(p.period_id,'National','Overall'),difference=(a,b)=>{const x=rateValue(a),y=rateValue(b);return x===null||y===null?'—':`${x-y>=0?'+':''}${(x-y).toFixed(2)} pp`;};return `<tr><th scope="row">${esc(p.exam_period_label)}</th><td class="lic-rate">${resultValue(mf,state.metric)}</td><td class="lic-rate">${resultValue(nf,state.metric)}</td><td class="lic-rate">${difference(mf,nf)}</td><td class="lic-rate">${resultValue(mo,state.metric)}</td><td class="lic-rate">${resultValue(no,state.metric)}</td><td class="lic-rate">${difference(mo,no)}</td><td>${topnotchers(p.period_id).length ? `<button class="btn ghost lic-view-period-top" type="button" data-id="${num(p.period_id)}" aria-label="View topnotchers for ${esc(p.exam_period_label)}">View (${topnotchers(p.period_id).length})</button>` : '—'}</td></tr>`;}).join(''), 'No exam periods match these filters.', 'Detailed examination results')}
      </section>`}`;
    const trendHead=root.querySelector('.lic-chart-pair')?.closest('.lic-panel')?.querySelector('.lic-panel-head');
    if(trendHead){const button=document.createElement('button');button.type='button';button.className='btn ghost';button.textContent='View detailed results';button.onclick=()=>{const details=root.querySelector('.lic-detail-panel');details.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});details.setAttribute('tabindex','-1');details.focus({preventScroll:true});};trendHead.append(button);}
    root.querySelector('#lic-apply').onclick=()=>{const from=root.querySelector('#lic-from').value,to=root.querySelector('#lic-to').value;if(from&&to&&from>to){const notice=root.querySelector('#lic-date-error');notice.hidden=false;notice.textContent='The start month must be before or equal to the end month.';return;}state.program=root.querySelector('#lic-program').value;state.from=from;state.to=to;state.year=root.querySelector('#lic-year').value;state.taker=root.querySelector('#lic-taker').value;state.dateWarning='';renderAndFocus(root,renderDashboard,'#lic-apply');};
    root.querySelector('[data-lic-dashboard-filters]').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input')){event.preventDefault();root.querySelector('#lic-apply').click();}});
    if (root.querySelector('#lic-metric')) root.querySelector('#lic-metric').onchange = event => { state.metric = event.target.value; renderAndFocus(root, renderDashboard, '#lic-metric'); };
    if (root.querySelector('#lic-chart-limit')) root.querySelector('#lic-chart-limit').onchange=event=>{state.chartLimit=event.target.value;renderAndFocus(root,renderDashboard,'#lic-chart-limit');};
    root.querySelector('#lic-clear').onclick = () => { state.from = ''; state.to = ''; state.year = ''; state.taker='Both'; state.program=''; state.dateWarning = ''; renderAndFocus(root, renderDashboard, '#lic-clear'); };
    root.querySelector('#lic-export').onclick = async event => {
      const button=event.currentTarget, message=root.querySelector('#lic-date-error');
      button.disabled=true;
      try { await exportDashboard(periods, current); }
      catch (error) { message.hidden=false; message.textContent=error.message || 'Could not create the Excel file. Please try again.'; }
      finally { button.disabled=false; }
    };
    root.querySelectorAll('.lic-view-period-top').forEach(button => button.onclick = () => showPeriodTopnotchers(period(button.dataset.id)));
    drawChart(root, chartPeriods);
  }
  function drawChart(root, periods) {
    clearLicensureCharts();
    const canvases = [...root.querySelectorAll('#lic-chart-first, #lic-chart-overall, #lic-chart-msu, #lic-chart-national')];
    if (!canvases.length) return;
    if (!window.Chart) {
      const fallback = document.createElement('p');
      fallback.className = 'lic-chart-fallback';
      fallback.textContent = 'The chart needs an internet connection. The detailed results remain available below.';
      const container = root.querySelector('.lic-chart-pair') || canvases[0].parentElement;
      container.replaceWith(fallback);
      return;
    }
    const values = (group, taker) => periods.map(p => {
      const row = result(p.period_id, group, taker);
      const raw = row?.[state.metric];
      if (row?.takers === null || row?.takers === undefined || row?.takers === '' || !Number.isFinite(Number(row.takers)) || Number(row.takers) <= 0) return null;
      return raw === null || raw === undefined || raw === '' || !Number.isFinite(Number(raw)) ? null : Number(raw);
    });
    const types = state.taker === 'Both' ? ['First', 'Overall'] : [state.taker];
    const dataset = (group, taker) => {
      const national = group === 'National', overall = taker === 'Overall';
      const color = national ? (overall ? '#9a6400' : '#c17d00') : (overall ? '#ab4a8f' : '#720455');
      return { label: `${national ? 'National' : 'MSU-GSC'} · ${overall ? 'Overall' : 'First-time'}`, group, taker, data: values(group, taker), borderColor: color, backgroundColor: color, borderDash: overall ? [6, 4] : [], pointStyle: overall ? 'triangle' : 'circle', tension: .25, spanGaps: false, pointRadius: periods.map(p => topnotchers(p.period_id).length ? 7 : 4), pointHitRadius: 8 };
    };
    const isRate = state.metric === 'rate';
    const makeChart = (canvas, groups, chartTypes = types) => {
      const series = groups.flatMap(group => chartTypes.map(taker => dataset(group, taker)));
      if (series.every(item => item.data.every(value => value === null))) {
        const message = document.createElement('p'); message.className = 'lic-empty'; message.textContent = 'No data is available for this group and selection.'; canvas.parentElement.replaceWith(message); return;
      }
      charts.push(new Chart(canvas, { type: 'line', data: { labels: periods.map(p => p.exam_period_label), datasets: series }, options: {
        responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: 'index' },
        onClick: (event, _active, chart) => {
          const point = chart.getElementsAtEventForMode(event, 'nearest', { intersect: true }, false)[0];
          if (point && topnotchers(periods[point.index].period_id).length) showPeriodTopnotchers(periods[point.index]);
        },
        plugins: { legend: { display: true, labels: { usePointStyle: true } }, tooltip: { callbacks: { label: context => {const row=result(periods[context.dataIndex].period_id,context.dataset.group,context.dataset.taker);return `${context.dataset.label}: ${context.parsed.y}${isRate ? '% · '+countText(row) : ''}`;} } } },
        scales: { y: { beginAtZero: true, max: isRate ? 100 : undefined, ticks: isRate ? {} : { precision: 0 }, afterFit: scale => { scale.width = 70; }, ...(!isRate ? { title: { display: true, text: state.metric === 'passers' ? 'Number of passers' : 'Number of takers' } } : {}) } }
      } }));
    };
    if (isRate) { if (state.taker !== 'Overall') makeChart(root.querySelector('#lic-chart-first'), ['MSU', 'National'], ['First']); if (state.taker !== 'First') makeChart(root.querySelector('#lic-chart-overall'), ['MSU', 'National'], ['Overall']); }
    else { makeChart(root.querySelector('#lic-chart-msu'), ['MSU']); makeChart(root.querySelector('#lic-chart-national'), ['National']); }
  }
  function showPeriodTopnotchers(examPeriod) {
    if (!examPeriod) return;
    const list = [...topnotchers(examPeriod.period_id)].sort((a, b) => num(a.rank_position) - num(b.rank_position) || a.full_name.localeCompare(b.full_name));
    if (!list.length) return;
    const dialog = openModal('Topnotchers', `<p class="muted">${esc(examinationName(examPeriod.program_id))} · ${esc(examPeriod.exam_period_label)}</p>${table(['Rank', 'Full Name', 'Rating'], list.map(t => `<tr><td>#${num(t.rank_position)}</td><th scope="row">${esc(t.full_name)}</th><td>${t.rating === null || t.rating === undefined || t.rating === '' ? '—' : num(t.rating).toFixed(2) + '%'}</td></tr>`).join(''), 'No topnotchers recorded.', 'Topnotchers for this examination period')}`, async () => {});
    dialog.classList.add('lic-topnotcher-dialog');
    dialog.querySelector('.lic-save').remove();
    dialog.querySelector('.lic-cancel').textContent = 'Close';
  }
  async function exportDashboard(periods, current) {
    const load = src => new Promise((resolve,reject) => { const script=document.createElement('script'); script.src=new URL(src,document.baseURI).href; script.onload=resolve; script.onerror=()=>reject(new Error('The Excel export files could not be loaded. Check the uploaded website files.')); document.head.append(script); });
    if (!window.JSZip) await load('vendor/jszip/jszip.min.js');
    if (!window.LicensureExcel) await load('js/licensure-excel.js?v=20261111-v3');
    const resultRows=[], topRows=[], numeric = value => hasNumber(value) ? Number(value) : null;
    for (const p of periods) {
      const course=program(p.program_id), prefix=[course?.program_name || '',course?.exam_title || '',p.exam_period_label];
      for (const type of (state.taker === 'Both' ? ['First','Overall'] : [state.taker])) {
        const m=result(p.period_id,'MSU',type), n=result(p.period_id,'National',type);
        resultRows.push([...prefix,type === 'First' ? 'First-time' : 'Overall',numeric(m?.passers),numeric(m?.takers),rateValue(m),numeric(n?.passers),numeric(n?.takers),rateValue(n)]);
      }
      for (const t of topnotchers(p.period_id)) topRows.push([t.full_name,course?.exam_title || '',course?.program_name || '',p.exam_period_label,numeric(t.rank_position),numeric(t.rating)]);
    }
    const scope=[state.program === 'all' ? 'All licensure examinations' : examinationName(state.program),state.year || 'All years',`${state.from || 'Earliest'} to ${state.to || 'Latest'}`,state.taker === 'Both' ? 'First-time and overall' : state.taker === 'First' ? 'First-time' : 'Overall'].join(' · ');
    const blob=await window.LicensureExcel.create({scope,results:resultRows,topnotchers:topRows});
    const link=document.createElement('a'), url=URL.createObjectURL(blob);
    link.href=url; link.download=`ome-licensure-${current?.program_key || 'all-programs'}.xlsx`; document.body.append(link); link.click(); setTimeout(()=>{link.remove();URL.revokeObjectURL(url);},60000);
  }

  function topFiltered() {
    let periods = state.data.periods;
    if (state.topProgram) periods = periods.filter(p => String(p.program_id) === state.topProgram);
    if (state.topYear) periods = periods.filter(p => p.exam_period_label.endsWith(state.topYear));
    if (state.topPeriod) periods = periods.filter(p => String(p.period_id) === state.topPeriod);
    const ids = new Set(periods.map(p => String(p.period_id)));
    return state.data.topnotchers.filter(t => ids.has(String(t.period_id))&&t.full_name.toLocaleLowerCase().includes(state.topName.toLocaleLowerCase())).sort((a, b) => (state.topSort==='name'?a.full_name.localeCompare(b.full_name):state.topSort==='rank'?num(a.rank_position)-num(b.rank_position):dateOf(period(b.period_id))-dateOf(period(a.period_id))) || a.full_name.localeCompare(b.full_name));
  }
  function topnotcherChart(records) {
    const byYear = Boolean(state.topProgram);
    const groups = new Map();
    records.forEach(record => {
      const exam = period(record.period_id);
      if (!exam) return;
      const year = /((?:19|20)\d{2})$/.exec(exam.exam_period_label || '');
      const key = byYear ? (year ? year[1] : 'Year unavailable') : String(exam.program_id);
      const label = byYear ? key : examinationName(exam.program_id);
      const group = groups.get(key) || { label, count: 0, college: program(exam.program_id)?.college || '' };
      group.count++;
      groups.set(key, group);
    });
    const items = [...groups.values()].sort(byYear
      ? (a, b) => a.label === 'Year unavailable' ? 1 : b.label === 'Year unavailable' ? -1 : Number(a.label) - Number(b.label)
      : (a, b) => b.count - a.count || a.label.localeCompare(b.label));
    const maximum = Math.max(1, ...items.map(item => item.count));
    return `<section class="card lic-panel lic-top-chart" aria-labelledby="lic-top-chart-title"><div class="lic-filter-heading"><div><span class="lic-eyebrow">Overview</span><h3 id="lic-top-chart-title">Topnotchers by ${byYear ? 'Year' : 'Licensure Examination'}</h3><p class="muted small">${byYear ? 'Recorded topnotchers for the selected licensure examination, grouped by exam year.' : 'Recorded topnotchers grouped by licensure examination.'} Based on the applied filters.</p></div><span class="lic-count">${records.length} matching record${records.length === 1 ? '' : 's'}</span></div>${items.length ? `<div class="lic-top-chart-body" role="list" aria-label="Topnotcher counts by ${byYear ? 'year' : 'licensure examination'}">${items.map(item => `<div class="lic-top-chart-row" role="listitem"><span class="lic-top-chart-label">${esc(item.label)}${!byYear ? `<span class="lic-sub">${esc(item.college || 'College not assigned')}</span>` : ''}</span><span class="lic-top-chart-track" aria-hidden="true"><span class="lic-top-chart-bar" style="--lic-bar-width:${item.count / maximum * 100}%;background:${collegeColor(item.college)}"></span></span><strong class="lic-top-chart-count">${item.count}<span class="sr-only"> topnotcher${item.count === 1 ? '' : 's'}</span></strong></div>`).join('')}</div>` : '<p class="lic-top-chart-empty" role="status">No topnotchers match the applied filters.</p>'}</section>`;
  }
  function loadTopnotchers(root) {
    const linked = O.readFilters({ program: '', year: '', exam: '', sort: 'date' });
    state.topProgram = linked.program;
    state.topYear = linked.year;
    state.topPeriod = linked.exam;
    state.topSort = ['date', 'rank', 'name'].includes(linked.sort) ? linked.sort : 'date';
    state.topPage = 1;
    state.topName = '';
    return loadPage(root, renderTopnotchers);
  }
  function renderTopnotchers(root) {
    const years = [...new Set(state.data.periods.map(p => p.exam_period_label.slice(-4)))].filter(y => /^\d{4}$/.test(y)).sort().reverse();
    const periodChoices = [...state.data.periods].sort((a, b) => dateOf(b) - dateOf(a));
    if (!years.includes(state.topYear)) state.topYear = '';
    if (!program(state.topProgram)) state.topProgram = '';
    if (!period(state.topPeriod)) state.topPeriod = '';
    O.writeFilters({ program: state.topProgram, year: state.topYear, exam: state.topPeriod, sort: state.topSort === 'date' ? '' : state.topSort });
    const top = topFiltered();
    const pages=Math.max(1,Math.ceil(top.length/10));state.topPage=Math.min(state.topPage,pages);const visible=top.slice((state.topPage-1)*10,state.topPage*10);
    root.innerHTML = `${head('Topnotchers', 'Recognizing outstanding licensure examination results.')}${feedback()}
      <section class="ome-filter-panel" data-lic-top-filters aria-label="Find a topnotcher"><div class="ome-filter-fields">
        <label>Exam year<select id="lic-top-year">${options(years, y => y, y => y, state.topYear, 'All years')}</select></label>
        <label>Licensure Examinations<select id="lic-top-program">${options(state.data.programs, p => p.program_id, p => examinationName(p.program_id), state.topProgram, 'All licensure examinations')}</select></label>
        <label>Topnotcher name<input type="search" id="lic-top-name" value="${esc(state.topName)}" placeholder="Search by name"></label></div>
        ${OMEUI.moreFilters(`<label>Exam date<select id="lic-top-period">${options(periodChoices, p => p.period_id, p => `${p.exam_period_label} · ${examinationName(p.program_id)}`, state.topPeriod, 'All exam dates')}</select></label><label>Sort by<select id="lic-top-sort"><option value="date" ${state.topSort==='date'?'selected':''}>Most recent</option><option value="rank" ${state.topSort==='rank'?'selected':''}>Rank</option><option value="name" ${state.topSort==='name'?'selected':''}>Name</option></select></label>`, Boolean(state.topPeriod || state.topSort !== 'date'))}
        <div class="ome-filter-actions"><button class="btn" id="lic-top-apply" type="button">Apply filters</button><button class="btn subtle" id="lic-top-clear" type="button">Clear filters</button>
        ${state.data.authenticated ? '<button class="btn" id="lic-top-add" type="button">Add topnotcher</button>' : ''}</div>
      ${OMEUI.context(`${top.length} topnotcher${top.length === 1 ? '' : 's'}`, [state.topYear || 'All years', state.topProgram ? examinationName(state.topProgram) : 'All licensure examinations', period(state.topPeriod)?.exam_period_label, state.topName ? `Search “${state.topName}”` : ''])}</section>${topnotcherChart(top)}<section class="card lic-panel lic-top-results" aria-labelledby="lic-top-list-title"><div class="lic-results-head"><div><span class="lic-eyebrow">Results</span><h3 id="lic-top-list-title">Topnotcher Records</h3></div><p class="lic-count" role="status">${top.length} topnotcher${top.length === 1 ? '' : 's'} found</p></div>
      ${table(['Exam Period', 'Licensure Examination / Program', 'Rank', 'Full Name', 'Rating', ...(state.data.authenticated ? ['Actions'] : [])], visible.map(t => {
        const p = period(t.period_id), course = program(p?.program_id);
        return `<tr><td class="lic-period-cell"><button type="button" class="lic-period-link" data-exam-period="${num(t.period_id)}">${esc(p?.exam_period_label || '')}</button></td><td><strong>${esc(examinationName(p?.program_id))}</strong><span class="lic-sub">${esc(course?.program_name || '')}</span></td><td><span class="lic-rank-badge">#${num(t.rank_position)}</span></td><th scope="row">${esc(t.full_name)}</th><td class="lic-rate">${t.rating === null ? '<span class="lic-unrecorded">Not recorded</span>' : num(t.rating).toFixed(2) + '%'}</td>${state.data.authenticated ? `<td class="lic-actions"><button class="btn ghost lic-top-edit" type="button" data-id="${num(t.topnotcher_id)}" aria-label="Edit ${esc(t.full_name)}">Edit</button><button class="btn danger lic-top-delete" type="button" data-id="${num(t.topnotcher_id)}" aria-label="Delete ${esc(t.full_name)}">Delete</button></td>` : ''}</tr>`;
      }).join(''), 'No topnotchers match these filters. Try another licensure examination or date.', 'Licensure examination topnotchers')}<div class="lic-pagination"><span>Showing ${top.length?(state.topPage-1)*10+1:0}–${Math.min(state.topPage*10,top.length)} of ${top.length}</span><div><button type="button" class="btn ghost" id="lic-top-prev" ${state.topPage===1?'disabled':''} aria-label="Previous page">&lt;</button><span>Page ${state.topPage} of ${pages}</span><button type="button" class="btn ghost" id="lic-top-next" ${state.topPage===pages?'disabled':''} aria-label="Next page">&gt;</button></div></div></section>`;
    root.querySelector('#lic-top-apply').onclick=()=>{state.topProgram=root.querySelector('#lic-top-program').value;state.topYear=root.querySelector('#lic-top-year').value;state.topPeriod=root.querySelector('#lic-top-period').value;state.topName=root.querySelector('#lic-top-name').value.trim();state.topSort=root.querySelector('#lic-top-sort').value;state.topPage=1;renderAndFocus(root,renderTopnotchers,'#lic-top-apply');};
    root.querySelector('[data-lic-top-filters]').addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input')){event.preventDefault();root.querySelector('#lic-top-apply').click();}});
    root.querySelector('#lic-top-clear').onclick = () => { state.topProgram = ''; state.topPeriod = ''; state.topYear = '';state.topName='';state.topSort='date';state.topPage=1; renderAndFocus(root, renderTopnotchers, '#lic-top-clear'); };
    root.querySelector('#lic-top-prev').onclick=()=>{state.topPage--;renderAndFocus(root,renderTopnotchers,'#lic-top-prev');};root.querySelector('#lic-top-next').onclick=()=>{state.topPage++;renderAndFocus(root,renderTopnotchers,'#lic-top-next');};
    root.querySelectorAll('[data-exam-period]').forEach(button=>button.onclick=()=>{const exam=period(button.dataset.examPeriod),bounds=periodBounds(exam);if(!exam)return;state.program=String(exam.program_id);state.year='';state.from=bounds?new Date(bounds.from).toISOString().slice(0,7):'';state.to=bounds?new Date(bounds.to).toISOString().slice(0,7):'';location.hash='#/licensure?'+new URLSearchParams({program:state.program,from:state.from,to:state.to});});
    root.querySelector('#lic-top-add')?.addEventListener('click', () => topModal(root));
    root.querySelectorAll('.lic-top-edit').forEach(b => b.onclick = () => topModal(root, state.data.topnotchers.find(t => num(t.topnotcher_id) === num(b.dataset.id))));
    root.querySelectorAll('.lic-top-delete').forEach(b => b.onclick = () => deleteTop(root, num(b.dataset.id)));
  }
  let dialogSequence = 0;
  function openModal(title, content, onSubmit, settings = {}) {
    const dialog = document.createElement('dialog');
    dialog.className = 'lic-dialog';
    const titleId = `lic-dialog-title-${++dialogSequence}`;
    const previousFocus = document.activeElement;
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.innerHTML = `<form method="dialog" class="lic-modal-form" data-editor-form><header><h2 id="${titleId}">${esc(title)}</h2><button type="button" class="lic-close" aria-label="Close dialog">×</button></header><div class="lic-modal-body">${content}<p class="lic-form-error" role="alert" tabindex="-1" hidden></p></div><footer><button type="button" class="btn subtle lic-cancel">Cancel</button><button type="submit" class="btn lic-save">${esc(settings.saveLabel || 'Save changes')}</button></footer></form>`;
    if (settings.destructive) dialog.classList.add('lic-confirm');
    document.body.append(dialog);
    const close = () => dialog.close();
    dialog.querySelector('.lic-close').onclick = close;
    dialog.querySelector('.lic-cancel').onclick = close;
    dialog.addEventListener('click', e => { if (e.target === dialog) close(); });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
      else {
        const target = document.querySelector('#view .lic-feedback, #view .section-head h2');
        if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
      }
    });
    dialog.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const error = dialog.querySelector('.lic-form-error');
      const button = dialog.querySelector('.lic-save');
      error.hidden = true; button.disabled = true;
      try {
        const afterClose = await onSubmit(dialog);
        if (afterClose === false) return;
        if (typeof afterClose === 'function') closeThen(dialog, afterClose);
        else close();
      }
      catch (cause) { error.textContent = cause.message; error.hidden = false; error.focus(); }
      finally { button.disabled = false; }
    };
    dialog.showModal();
    (settings.destructive ? dialog.querySelector('.lic-cancel') : dialog.querySelector('[required]') || dialog.querySelector('.lic-close')).focus();
    return dialog;
  }
  function confirmDelete(message, title, action) {
    return omeConfirm({title, message:message+' This cannot be undone.', action, destructive:true});
  }
  function closeThen(dialog, next) {
    dialog.addEventListener('close', next, { once: true });
    dialog.close();
  }
  function topModal(root, item) {
    const currentPeriod = item?.period_id || state.topPeriod || state.data.periods.find(p => !state.topProgram || String(p.program_id) === state.topProgram)?.period_id || '';
    const dialog = openModal(item ? 'Edit Topnotcher' : 'Add Topnotcher', `<p class="muted small">Choose the examination, then enter the ranking details.</p><div class="lic-form-grid">
      <label>Program<select name="program_id" required>${options(state.data.programs, p => p.program_id, p => p.program_name, period(currentPeriod)?.program_id || state.topProgram)}</select></label>
      <label>Exam date<select name="period_id" required></select></label>
      <label>Rank<input type="number" name="rank_position" min="1" required value="${item ? num(item.rank_position) : ''}"></label>
      <label>Rating (%)<input type="number" name="rating" min="0" max="100" step="0.01" value="${item?.rating ?? ''}" placeholder="Optional"></label>
      <label class="lic-wide">Full name<input type="text" name="full_name" maxlength="255" required value="${esc(item?.full_name || '')}"></label>
    </div>`, async modal => {
      const form = modal.querySelector('form');
      await request('save-topnotcher', { topnotcher_id: item ? num(item.topnotcher_id) : 0, period_id: Number(form.elements.period_id.value), rank_position: Number(form.elements.rank_position.value), full_name: form.elements.full_name.value.trim(), rating: form.elements.rating.value === '' ? null : Number(form.elements.rating.value) });
      await refresh(); setNotice(item ? 'Topnotcher updated.' : 'Topnotcher added.');
      const { scrollX, scrollY } = window;
      return () => { renderTopnotchers(root); window.scrollTo(scrollX, scrollY); };
    }, { saveLabel: item ? 'Save changes' : 'Add topnotcher' });
    const pSelect = dialog.querySelector('[name=program_id]'), dSelect = dialog.querySelector('[name=period_id]');
    function sync() {
      const choices = state.data.periods.filter(p => String(p.program_id) === pSelect.value).sort((a, b) => dateOf(b) - dateOf(a));
      dSelect.innerHTML = options(choices, p => p.period_id, p => p.exam_period_label, currentPeriod, 'Select exam date');
    }
    pSelect.onchange = () => { sync(); dSelect.value = ''; };
    sync();
  }
  async function deleteTop(root, id) {
    const item = state.data.topnotchers.find(t => num(t.topnotcher_id) === id);
    if (!item || !await confirmDelete(`Delete ${item.full_name} from ${periodName(item.period_id)}?`, 'Delete topnotcher?', 'Delete topnotcher')) return;
    try { await request('delete-topnotcher', { topnotcher_id: id }); await refresh(); setNotice('Topnotcher deleted.'); renderTopnotchers(root); }
    catch (error) { setNotice(error.message, true); renderTopnotchers(root); }
  }

  function renderManage(root) {
    const canEdit = state.data.authenticated;
    const list = state.data.programs.filter(p => `${p.program_name} ${p.exam_title}`.toLowerCase().includes(state.search.toLowerCase()));
    const programCount = state.data.programs.length;
    const activeCount = state.data.programs.filter(p => p.status === 'Active').length;
    const periodCount = state.data.periods.length;
      root.innerHTML = `${head('Manage Licensure Data', canEdit ? 'Maintain programs, examination periods, results, and topnotchers.' : 'Read-only access to programs and exam results.', canEdit ? '<button class="btn" id="lic-add-program" type="button">Add program</button><button class="btn ghost" id="lic-backup" type="button">Export backup</button><button class="btn ghost" id="lic-history" type="button">Change history</button>' : '')}${feedback()}
      <section class="lic-manage-overview" aria-label="Licensure records overview"><div class="lic-manage-stat"><span class="lic-stat-label">Programs</span><strong>${programCount}</strong><span class="lic-stat-note">${activeCount} active</span></div><div class="lic-manage-stat"><span class="lic-stat-label">Exam periods</span><strong>${periodCount}</strong><span class="lic-stat-note">Across all programs</span></div><div class="lic-manage-stat"><span class="lic-stat-label">Topnotchers</span><strong>${state.data.topnotchers.length}</strong><span class="lic-stat-note">Recorded results</span></div></section>
      <section class="card lic-panel lic-directory-panel"><div class="lic-filter-heading"><div><span class="lic-eyebrow">Program directory</span><h3>Find a Program</h3><p class="muted small">Search by course or licensure examination, then open its records below.</p></div></div><div class="lic-panel-head lic-directory-tools"><label class="lic-search">Search programs<input type="search" id="lic-search" placeholder="Search by program or examination" value="${esc(state.search)}" autocomplete="off"></label><span class="lic-count-pill" role="status">${list.length} of ${programCount} programs</span></div></section>
      <section class="lic-list-section" aria-labelledby="lic-program-list-title"><div class="lic-list-heading"><div><span class="lic-eyebrow">Examinations</span><h3 id="lic-program-list-title">Programs and Examinations</h3></div><p class="muted small">${canEdit ? 'View periods, edit details, or add a new exam period.' : 'Open a program to see its exam periods.'}</p></div><div class="lic-program-grid">${list.length ? list.map(p => `<article class="lic-program-card"><div class="lic-program-card-top"><span class="lic-program-type">Licensure program</span><span class="lic-status ${p.status === 'Active' ? 'is-active' : 'is-inactive'}">${esc(p.status)}</span></div><h4>${esc(p.program_name)}</h4><div class="lic-program-exam"><span class="lic-detail-label">Examination</span><p>${esc(p.exam_title)}</p></div><div class="lic-program-card-bottom"><span class="lic-period-count"><strong>${state.data.periods.filter(x => num(x.program_id) === num(p.program_id)).length}</strong> exam periods</span><div class="lic-card-actions"><button class="btn lic-program-periods" type="button" data-id="${num(p.program_id)}" aria-label="View exam periods for ${esc(p.program_name)}">View periods</button>${canEdit ? `<button class="btn ghost lic-program-edit" type="button" data-id="${num(p.program_id)}" aria-label="Edit ${esc(p.program_name)}">Edit</button><button class="btn ghost lic-program-add-period" type="button" data-id="${num(p.program_id)}" aria-label="Add exam period for ${esc(p.program_name)}">Add period</button>` : ''}</div></div></article>`).join('') : '<p class="lic-empty-state">No programs match this search. Try a different name or examination.</p>'}</div></section>`;
    root.querySelector('#lic-search').oninput = e => {
      state.search = e.target.value;
      setNotice('');
      const start = e.target.selectionStart, end = e.target.selectionEnd;
      renderManage(root);
      const search = root.querySelector('#lic-search');
      search.focus();
      search.setSelectionRange(start, end);
    };
    root.querySelectorAll('.lic-program-periods').forEach(b => b.onclick = () => periodsModal(root, num(b.dataset.id)));
    if (!canEdit) return;
    root.querySelector('#lic-add-program').onclick = () => programModal(root);
    root.querySelector('#lic-backup').onclick=async()=>{try{const snapshot=await request('data');O.downloadText('ome-licensure-backup-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify({format:'ome-licensure-backup-v1',exported_at:new Date().toISOString(),programs:snapshot.programs,periods:snapshot.periods,results:snapshot.results,topnotchers:snapshot.topnotchers},null,2),'application/json');setNotice('Licensure backup downloaded.');renderManage(root);}catch(error){setNotice(error.message,true);renderManage(root);}};
    root.querySelector('#lic-history').onclick=async()=>{try{const history=await request('audit');const entries=history.entries||[];const dialog=openModal('Licensure Change History',`<p class="muted small">Most recent ${entries.length} recorded changes. Times are in UTC; entries begin after the audit table is installed.</p>${table(['Time (UTC)','Administrator','Action','Record ID','Submitted Details'],entries.map(entry=>`<tr><td>${esc(entry.created_at)}</td><td>${esc(entry.actor_name)}</td><td>${esc(entry.action_name)}</td><td>${num(entry.target_id)}</td><td><details><summary>View Details</summary><pre class="lic-history-json">${esc(JSON.stringify(JSON.parse(entry.details_json||'{}'),null,2))}</pre></details></td></tr>`).join(''),'No changes recorded yet.','Licensure change history')}`,async()=>{});dialog.classList.add('lic-dialog-wide');dialog.querySelector('.lic-save').remove();dialog.querySelector('.lic-cancel').textContent='Close';}catch(error){setNotice(error.message,true);renderManage(root);}};
    root.querySelectorAll('.lic-program-edit').forEach(b => b.onclick = () => programModal(root, program(b.dataset.id)));
    root.querySelectorAll('.lic-program-add-period').forEach(b => b.onclick = () => periodModal(root, num(b.dataset.id)));
  }
  function programModal(root, item) {
    openModal(item ? 'Edit Program' : 'Add Program', `<p class="muted small">Program information is used in the dashboard, filters, and exports.</p><div class="lic-form-grid">
      <label class="lic-wide">Program name<input name="program_name" type="text" maxlength="255" required value="${esc(item?.program_name || '')}"></label>
      <label class="lic-wide">College / institute<select name="college">${options([...new Set([...(state.data.directory?.colleges || []).map(c => c.name), ...(item?.college ? [item.college] : [])])], value => value, value => value, item?.college || '', 'Not assigned')}</select></label>
      <label class="lic-wide">Examination title<input name="exam_title" type="text" maxlength="255" required value="${esc(item?.exam_title || '')}"></label>
      <label>Program key<input name="program_key" type="text" pattern="[A-Za-z0-9_-]{2,50}" maxlength="50" required value="${esc(item?.program_key || '')}" title="2 to 50 letters, numbers, underscores, or hyphens"></label>
      <label>Display order<input name="sort_order" type="number" min="0" value="${num(item?.sort_order)}" required></label>
      <label>Status<select name="status"><option ${item?.status !== 'Inactive' ? 'selected' : ''}>Active</option><option ${item?.status === 'Inactive' ? 'selected' : ''}>Inactive</option></select></label>
    </div>`, async dialog => {
      const f = dialog.querySelector('form').elements;
      await request('save-program', { program_id: num(item?.program_id), program_name: f.program_name.value.trim(), college: f.college.value, exam_title: f.exam_title.value.trim(), program_key: f.program_key.value.trim(), sort_order: Number(f.sort_order.value), status: f.status.value });
      await refresh(); setNotice(item ? 'Program updated.' : 'Program added.');
      const { scrollX, scrollY } = window;
      return () => { renderManage(root); window.scrollTo(scrollX, scrollY); };
    }, { saveLabel: item ? 'Save changes' : 'Add program' });
  }
  function periodsModal(root, programId, restore = null) {
    const course = program(programId);
    const canEdit = state.data.authenticated;
    const list = state.data.periods.filter(p => num(p.program_id) === programId).sort((a, b) => dateOf(b) - dateOf(a));
    const content = `${feedback()}<p class="muted">${esc(course?.program_name || '')} · ${esc(course?.exam_title || '')}</p><div class="lic-modal-toolbar"><span>${list.length} exam period${list.length === 1 ? '' : 's'}</span>${canEdit ? '<button class="btn" type="button" id="lic-modal-add-period">Add period</button>' : ''}</div>
      ${table(['Period', 'MSU First-Time', 'MSU Overall', 'National First-Time', 'National Overall', ...(canEdit ? ['Actions'] : [])], list.map(p => `<tr><th scope="row">${esc(p.exam_period_label)}</th><td class="lic-rate">${rate(result(p.period_id, 'MSU', 'First'))}</td><td class="lic-rate">${rate(result(p.period_id, 'MSU', 'Overall'))}</td><td class="lic-rate">${rate(result(p.period_id, 'National', 'First'))}</td><td class="lic-rate">${rate(result(p.period_id, 'National', 'Overall'))}</td>${canEdit ? `<td class="lic-actions"><button class="btn ghost lic-period-edit" type="button" data-id="${num(p.period_id)}" aria-label="Edit ${esc(p.exam_period_label)}">Edit</button><button class="btn danger lic-period-delete" type="button" data-id="${num(p.period_id)}" aria-label="Delete ${esc(p.exam_period_label)}">Delete</button></td>` : ''}</tr>`).join(''), 'No exam periods yet.', 'Exam period output')}`;
    const dialog = openModal('Exam Period Output', content, async () => {});
    dialog.classList.add('lic-dialog-wide');
    dialog.querySelector('.lic-save').remove();
    dialog.querySelector('.lic-cancel').textContent = 'Close';
    if (restore) dialog.querySelector('.lic-modal-body').scrollTop = restore.scrollTop;
    if (!canEdit) return;
    const returnContext = () => ({ scrollTop: dialog.querySelector('.lic-modal-body').scrollTop });
    dialog.querySelector('#lic-modal-add-period').onclick = () => { const context = returnContext(); closeThen(dialog, () => periodModal(root, programId, null, context)); };
    dialog.querySelectorAll('.lic-period-edit').forEach(b => b.onclick = () => { const item = period(b.dataset.id), context = returnContext(); closeThen(dialog, () => periodModal(root, programId, item, context)); });
    dialog.querySelectorAll('.lic-period-delete').forEach(b => b.onclick = async () => {
      const p = period(b.dataset.id);
      if (!await confirmDelete(`Delete ${p.exam_period_label} and all its results and topnotchers?`, 'Delete examination period?', 'Delete period')) return;
      try { await request('delete-period', { period_id: num(p.period_id) }); await refresh(); setNotice('Exam period deleted.'); closeThen(dialog, () => { renderManage(root); periodsModal(root, programId); }); }
      catch (error) { const message = dialog.querySelector('.lic-form-error'); message.textContent = error.message; message.hidden = false; message.focus(); }
    });
  }
  function topRow(item = {}) {
    return `<div class="lic-top-row"><label>Rank<input type="number" name="rank" min="1" required value="${item.rank_position ?? ''}"></label><label>Full name<input type="text" name="name" maxlength="255" required value="${esc(item.full_name || '')}"></label><label>Rating (%)<input type="number" name="rating" min="0" max="100" step="0.01" value="${item.rating ?? ''}" placeholder="Optional"></label><button class="btn danger lic-remove-top" type="button" aria-label="Remove topnotcher row">Remove</button></div>`;
  }
  function periodModal(root, programId, item, returnContext = null) {
    const course = program(programId);
    const months=['January','February','March','April','May','June','July','August','September','October','November','December'],bounds=periodBounds(item),start=bounds?new Date(bounds.from):null,end=bounds?new Date(bounds.to):null;
    const monthOptions=selected=>'<option value="">Select month</option>'+months.map((m,i)=>`<option value="${i+1}" ${selected===i+1?'selected':''}>${m}</option>`).join('');
    const metrics = [['MSU', 'First', 'MSU first-time'], ['MSU', 'Overall', 'MSU overall'], ['National', 'First', 'National first-time'], ['National', 'Overall', 'National overall']];
    const metricHtml = metrics.map(([group, type, label]) => {
      const r = item ? result(item.period_id, group, type) : null;
      const missing=!r||(!hasNumber(r.passers)&&!hasNumber(r.takers)),partial=!!r&&(hasNumber(r.passers)!==hasNumber(r.takers));
      return `<fieldset class="lic-metric" data-key="${group}:${type}"><legend>${label}</legend><label class="lic-unavailable"><input type="checkbox" name="unavailable" ${missing?'checked':''}> Not available</label><label>Passers<input type="number" name="passers" min="0" step="1" ${missing?'disabled':'required'} value="${hasNumber(r?.passers)?Number(r.passers):''}"></label><label>Takers<input type="number" name="takers" min="0" step="1" ${missing?'disabled':'required'} value="${hasNumber(r?.takers)?Number(r.takers):''}"></label><output>${partial?'Complete counts':rate(r)}</output>${partial?'<p class="lic-partial-warning">This existing result is incomplete. Complete both values or mark it unavailable.</p>':''}</fieldset>`;
    }).join('');
    const dialog = openModal(item ? 'Edit Exam Period' : 'Add Exam Period', `<p class="muted">${esc(course?.program_name || '')} · ${esc(course?.exam_title || '')}</p>${item?`<p class="muted small">Existing label: ${esc(item.exam_period_label)}${bounds?'':' · Select its correct date before saving.'}</p>`:''}<div class="lic-date-grid"><label>First month<select name="exam_month" required>${monthOptions(start?start.getUTCMonth()+1:null)}</select></label><label>Last month (optional)<select name="exam_end_month"><option value="">Same month</option>${months.map((m,i)=>`<option value="${i+1}" ${end&&start&&end.getUTCMonth()!==start.getUTCMonth()&&end.getUTCMonth()===i?'selected':''}>${m}</option>`).join('')}</select></label><label>Year<input type="number" name="exam_year" min="1900" max="2099" required value="${start?start.getUTCFullYear():''}" placeholder="2026"></label></div><p class="muted small">Enter passers and takers for each group, or mark the result unavailable. Passing rates update automatically.</p><div class="lic-metric-grid">${metricHtml}</div><div class="lic-modal-toolbar"><div><h3>Topnotchers</h3><p class="muted small">Optional; rows removed here are deleted when you save.</p></div></div><div id="lic-top-rows">${item ? topnotchers(item.period_id).map(topRow).join('') : ''}</div><div class="lic-modal-toolbar" style="justify-content:flex-end"><button class="btn ghost" type="button" id="lic-add-top-row">Add topnotcher</button></div>`, async modal => {
      const first=Number(modal.querySelector('[name=exam_month]').value),last=Number(modal.querySelector('[name=exam_end_month]').value)||first,year=Number(modal.querySelector('[name=exam_year]').value);if(last<first)throw Error('The last month must not be earlier than the first month.');
      const label=months[first-1]+(last===first?'':' & '+months[last-1])+' '+year;
      const results = {};
      modal.querySelectorAll('.lic-metric').forEach(box => { const missing=box.querySelector('[name=unavailable]').checked;results[box.dataset.key] = { passers: missing?null:Number(box.querySelector('[name=passers]').value), takers: missing?null:Number(box.querySelector('[name=takers]').value) }; });
      const topnotchers = [...modal.querySelectorAll('.lic-top-row')].map(row => ({ rank_position: Number(row.querySelector('[name=rank]').value), full_name: row.querySelector('[name=name]').value.trim(), rating: row.querySelector('[name=rating]').value === '' ? null : Number(row.querySelector('[name=rating]').value) }));
      const review=metrics.map(([g,t,title])=>{const row=results[g+':'+t];return `${title}: ${row.takers===null?'Not available':row.passers+' / '+row.takers+' · '+(row.takers?(row.passers/row.takers*100).toFixed(2)+'%':'No takers')}`;}).join('\n');const oldNames=item?topnotchersForReview(item.period_id):[];const removed=oldNames.filter(name=>!topnotchers.some(t=>t.full_name===name)),added=topnotchers.filter(t=>!oldNames.includes(t.full_name)).map(t=>t.full_name);if(!await omeConfirm({title:'Save Examination Results?',message:`${label}\n\n${review}\n\nTopnotchers to save: ${topnotchers.length}${added.length?'\nAdded: '+added.join(', '):''}${removed.length?'\nRemoved: '+removed.join(', '):''}`,action:'Save results'}))return false;
      await request('save-period', { period_id: num(item?.period_id), program_id: programId, exam_period_label: label, results, topnotchers });
      await refresh(); setNotice(item ? 'Exam period updated.' : 'Exam period added.');
      const { scrollX, scrollY } = window;
      return () => {
        renderManage(root);
        window.scrollTo(scrollX, scrollY);
        if (returnContext) periodsModal(root, programId, returnContext);
      };
    }, { saveLabel: item ? 'Save changes' : 'Add exam period' });
    dialog.classList.add('lic-dialog-wide');
    const rows = dialog.querySelector('#lic-top-rows');
    const addTopButton = dialog.querySelector('#lic-add-top-row');
    const bottomToolbar = addTopButton.parentElement;
    const headingToolbar = rows.previousElementSibling;
    function positionTopnotcherButton() {
      const hasRows = Boolean(rows.querySelector('.lic-top-row'));
      (hasRows ? bottomToolbar : headingToolbar).appendChild(addTopButton);
      bottomToolbar.style.display = hasRows ? '' : 'none';
    }
    positionTopnotcherButton();
    addTopButton.onclick = () => { rows.insertAdjacentHTML('beforeend', topRow()); positionTopnotcherButton(); rows.lastElementChild.querySelector('[name=rank]').focus(); };
    rows.onclick = e => { if (e.target.closest('.lic-remove-top')) { e.target.closest('.lic-top-row').remove(); positionTopnotcherButton(); addTopButton.focus({ preventScroll: true }); } };
    dialog.querySelectorAll('.lic-metric').forEach(box => {
      const unavailable=box.querySelector('[name=unavailable]');unavailable.onchange=()=>{box.querySelectorAll('[name=passers],[name=takers]').forEach(input=>{input.disabled=unavailable.checked;input.required=!unavailable.checked;input.setCustomValidity('');});box.querySelector('output').textContent=unavailable.checked?'—':'Enter counts';};
      box.oninput = () => {
        const passers = box.querySelector('[name=passers]');
        const takers = box.querySelector('[name=takers]');
        const p = Number(passers.value), t = Number(takers.value);
        passers.setCustomValidity(passers.value !== '' && takers.value !== '' && p > t ? 'Passers cannot exceed takers.' : '');
        box.querySelector('output').textContent = unavailable.checked?'—':passers.validationMessage ? 'Check counts' : passers.value===''||takers.value===''?'Enter counts':t > 0 ? (p / t * 100).toFixed(2) + '%' : 'No takers';
      };
    });
  }

  O.views.licensure = loadDashboard;
  O.views['licensure-topnotchers'] = loadTopnotchers;
  O.views['licensure-manage'] = root => loadPage(root, renderManage);
})();
