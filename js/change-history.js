(function () {
  'use strict';
  const O = window.OME;
  const modules = {
    homepage: 'Homepage', surveys: 'Client Satisfaction Survey', 'teaching-efficiency': 'Teaching Efficiency Rating',
    'university-kpi': 'University KPI Monitoring', infrastructure: 'Infrastructure Projects', finance: 'Financial Performance', publications: 'Publications',
    directory: 'Organization Directory', 'annual-reports': 'Annual Reports', accounts: 'Account Management'
  };
  const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Manila' });
  const displayAction = name => name.charAt(0).toUpperCase() + name.slice(1).replaceAll('-', ' ');

  O.views['change-history'] = root => {
    const detailed = O.Store.authenticated;
    const viewer = O.Store.user?.role === 'viewer';
    root.innerHTML = `<div class="section-head"><div><h2>Change History</h2><p class="muted">See when OME administrators changed records and settings.</p></div></div>
      <section class="card"><div class="btn-row"><label>Section <select data-history-module><option value="">All sections</option>
      ${Object.entries(modules).filter(([key]) => detailed || key !== 'accounts').map(([key, title]) => `<option value="${key}">${title}</option>`).join('')}</select></label>
      ${viewer ? '<a href="#/licensure">Open Licensure Dashboard</a><a href="#/infrastructure">Open Infrastructure Dashboard</a>' : '<a href="#/licensure-manage">Open Licensure Manage Data</a><a href="#/infrastructure-manage">Open Infrastructure Manage Data</a>'}</div>
      ${detailed ? '<p class="small muted">New changes appear here. Previous licensure changes are available in Licensure Manage Data.</p>' : ''}
      <p role="status" class="small muted" data-history-status></p><div data-history-list></div>
      <div class="btn-row"><button class="btn ghost" data-history-prev type="button" disabled>Previous</button>
      <button class="btn ghost" data-history-next type="button" disabled>Next</button>
      <button class="btn ghost" data-history-retry type="button" hidden>Try again</button></div></section>`;
    const filter = root.querySelector('[data-history-module]');
    const holder = root.querySelector('[data-history-list]');
    const notice = root.querySelector('[data-history-status]');
    const previous = root.querySelector('[data-history-prev]');
    const next = root.querySelector('[data-history-next]');
    const retry = root.querySelector('[data-history-retry]');
    const selection = O.readFilters({ module: '' }).module;
    filter.value = Object.hasOwn(modules, selection) ? selection : '';
    let pages = [''];
    let generation = 0;
    async function load() {
      const current = ++generation;
      previous.disabled = next.disabled = retry.hidden = true;
      holder.replaceChildren();
      notice.textContent = 'Loading change history…';
      try {
        const params = new URLSearchParams({ module: filter.value, before: pages[pages.length - 1] });
        const response = await fetch('/change_history_api.php?' + params, { cache: 'no-store' });
        const data = await response.json();
        if (!holder.isConnected || current !== generation) return;
        if (!response.ok) throw new Error(data.error || 'Could not load change history.');
        notice.textContent = data.entries.length ? `Page ${pages.length} · ${data.entries.length} changes` : 'No changes recorded for this selection.';
        if (data.entries.length) holder.innerHTML = `<div class="table-wrap"><table><caption class="sr-only">Administrator Changes, Newest First</caption>
          <thead><tr>${['Date and time (Philippine time)', 'Section', 'Change', ...(detailed ? ['Record', 'Changed by'] : [])].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
          <tbody>${data.entries.map(row => `<tr><td>${O.esc(date.format(new Date(row.created_at.replace(' ', 'T') + 'Z')))}</td>
          <td>${O.esc(modules[row.module] || row.module)}</td><td>${O.esc(displayAction(row.action_name))}</td>${detailed ? `<td>${O.esc(row.record_ref || '—')}</td><td>${O.esc(row.actor_name)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
        previous.disabled = pages.length === 1;
        next.disabled = !data.next;
        next.onclick = () => { pages.push(data.next); load(); };
      } catch (error) {
        if (holder.isConnected && current === generation) { notice.textContent = error.message; retry.hidden = false; }
      }
    }
    filter.onchange = () => { O.writeFilters({ module: filter.value }); pages = ['']; load(); };
    previous.onclick = () => { if (pages.length > 1) pages.pop(); load(); };
    retry.onclick = load;
    load();
  };
})();
