(function () {
  'use strict';
  const O = window.OME, esc = O.esc;
  const fields = [
    ['publication_title', 'Publication Title', 1000], ['publication_date', 'Date of Publication', 100],
    ['publication_venue', 'Book Chapter/Journal/Conference Proceedings Published', 1000], ['volume_issue', 'Volume No. (Issue No.)', 100], ['author_name', 'Author', 255],
    ['school', 'School', 500], ['college', 'College/Domain', 500], ['department', 'Department/Laboratory', 500], ['doi', 'DOI', 255], ['scopus_eid', 'Scopus EID', 100]
  ];
  const pubFields = [...fields.slice(0, 4), ...fields.slice(8)];
  const authorFields = fields.slice(4, 8);
  let data = null, token = 0;
  let scrollCleanup = () => {};
  const pageSize = 10;
  const filterFields = fields.filter(([key]) => ['publication_date', 'college', 'department'].includes(key));
  const normalized = value => String(value || '').trim().toLowerCase();
  // Format conventional numeric volume/issue values without altering stored data
  // or guessing at free-form values such as book chapters and supplements.
  function formatVolumeIssue(value) {
    const original = String(value ?? '').trim();
    const match = original.match(/^(\d+[A-Za-z]?)\s*(?:\(\s*([^()]+?)\s*\))?$/);
    return match ? `Vol. ${match[1]}${match[2] ? `, No. ${match[2]}` : ''}` : original;
  }
  // Faculty sheet, Performance Summary Report, second semester 2025–2026.
  let facultyDepartments = {
    'College of Agriculture': ['Agricultural Business Management', 'Agricultural and Biosystems Engineering', 'Animal Science', 'Plant Science'],
    'College of Business Administration and Accountancy': ['Accountancy', 'Economics, Management and Marketing'],
    'College of Education': ['Elementary Education', 'Physical Education', 'Secondary Education'],
    'College of Engineering': ['Civil Engineering', 'Electrical Engineering', 'Electronics and Communications Engineering', 'Engineering Technology', 'Mechanical Engineering'],
    'College of Fisheries and Aquatic Sciences': ['Aquaculture', 'Fish Processing and Marine Biology'],
    'College of Health Sciences': ['Nursing'],
    'College of Medicine': ['Basic Sciences', 'Clinical Sciences', 'Community and Allied Services'],
    'College of Natural Sciences and Mathematics': ['Biological Sciences and Environmental Studies', 'Chemistry', 'Information Technology and Physics', 'Mathematics'],
    'College of Social Sciences and Humanities': ['English', 'Filipino', 'History', 'Political Science', 'Psychology', 'Sociology'],
    'Institute of Islamic, Arabic, and International Studies': ['Islamic Studies'],
    'Office of the Vice Chancellor for Research, Extension, and Innovation': ['Histopathology Laboratory']
  };
  function useOrganizationDirectory(directory) {
    if (!directory || !Array.isArray(directory.colleges) || !Array.isArray(directory.departments)) return;
    const byId = new Map(directory.colleges.map(college => [String(college.id), college.name]));
    const choices = Object.fromEntries(directory.colleges.map(college => [college.name, []]));
    directory.departments.forEach(department => { const college = byId.get(String(department.college_id)); if (college) choices[college].push(department.name); });
    facultyDepartments = choices;
  }
  const collegeAliases = {
    'coed': 'College of Education', 'cnsm': 'College of Natural Sciences and Mathematics',
    'cssh': 'College of Social Sciences and Humanities',
    'ovcrei': 'Office of the Vice Chancellor for Research, Extension, and Innovation'
  };
  function nameKey(value) {
    return normalized(value).replace(/&/g, ' and ').replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function canonicalCollege(value) {
    const key = nameKey(value), alias = collegeAliases[key];
    return alias || Object.keys(facultyDepartments).find(name => nameKey(name) === key) || String(value || '').trim();
  }
  function publicationCollegeColor(name) {
    const colors={
      'college of education':'#201287', 'college of engineering':'#D45B00', 'college of agriculture':'#16642C',
      'college of social sciences and humanities':'#B50916', 'college of natural sciences and mathematics':'#581017',
      'college of business administration and accountancy':'#A36B00', 'college of fisheries and aquatic sciences':'#007EAF',
      'institute of islamic arabic and international studies':'#730D19', 'college of health sciences':'#A22B88', 'college of law':'#5300A0'
    };
    return colors[nameKey(canonicalCollege(name))] || '#52606D';
  }
  function departmentKey(value) {
    return nameKey(value).replace(/\bdept\b/g, 'department').replace(/\binfo\b/g, 'information').replace(/\btech\b/g, 'technology').replace(/\bcomm\b/g, 'communications').replace(/^department of /, '').replace(/ department$/, '').replace(/\s+/g, ' ').trim();
  }
  function canonicalDepartment(college, value) {
    const raw = String(value || '').trim();
    let key = departmentKey(raw);
    if (canonicalCollege(college) === 'College of Education') key = key.replace(/^bachelor of /, '');
    if (canonicalCollege(college) === 'College of Natural Sciences and Mathematics' && key === 'science') key = 'biological sciences and environmental studies';
    if (canonicalCollege(college) === 'College of Agriculture' && key === 'agricultural engineering') key = 'agricultural and biosystems engineering';
    if (canonicalCollege(college) === 'Office of the Vice Chancellor for Research, Extension, and Innovation' && key === 'histopathology laborartory') key = 'histopathology laboratory';
    return (facultyDepartments[canonicalCollege(college)] || []).find(name => departmentKey(name) === key) || raw;
  }
  function uniqueOptions(values) {
    const seen = new Map();
    values.forEach(value => { const name = String(value || '').trim(); if (name && !seen.has(normalized(name))) seen.set(normalized(name), name); });
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }
  function collegeChoices() {
    return uniqueOptions(Object.keys(facultyDepartments));
  }
  function departmentChoices(college) {
    if (!college) return [];
    return uniqueOptions(facultyDepartments[canonicalCollege(college)] || []);
  }
  function selectOptions(values, placeholder) {
    return `<option value="">${esc(placeholder)}</option>${values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('')}`;
  }
  function pagination(page, total) {
    const pages = Math.max(1, Math.ceil(total / pageSize));
    return `<nav class="pub-pagination" aria-label="Results pages"><button class="btn btn-outline" type="button" data-page="prev" aria-label="Previous page" ${page <= 1 ? 'disabled' : ''}>&lt;</button><span>Page ${page} of ${pages}</span><button class="btn btn-outline" type="button" data-page="next" aria-label="Next page" ${page >= pages ? 'disabled' : ''}>&gt;</button></nav>`;
  }
  async function request(action, body) {
    const response = await fetch('publications_api.php?action=' + action, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', headers: body === undefined ? {} : {'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body) });
    let result;
    try { result = await response.json(); }
    catch (_) { throw new Error(body===undefined?'The server returned an unexpected response. Please try again.':'The server did not confirm the change. Check the records before retrying.'); }
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    if (body !== undefined) document.getElementById('pub-history')?.dispatchEvent(new Event('publication-saved'));
    return result;
  }
  const value = v => v ? esc(v).replace(/\n/g, '<br>') : '<span class="muted">—</span>';
  function header(title, description, action = '') { return `<div class="section-head kpi-page-head pub-page-head"><div><span class="kpi-head-eyebrow">Office of Monitoring and Evaluation · Research</span><h2>${title}</h2><p class="muted">${description}</p></div><div class="kpi-head-action">${action}</div></div>`; }
  function isGsc(school) {
    const name = String(school || '').trim().toLowerCase().replace(/[–—]/g, '-').replace(/\s*[-]\s*/g, '-').replace(/\s+/g, ' ');
    return ['msu-gsc', 'mindanao state university-general santos'].includes(name);
  }
  function publicationKey(row) {
    return JSON.stringify(fields.slice(0, 3).map(([name]) => String(row[name] || '').trim().toLowerCase()));
  }
  function publicationYear(date) {
    const years = String(date || '').match(/\b(?:1[0-9]{3}|2[0-9]{3})\b/g) || [];
    const unique = [...new Set(years)];
    return unique.length === 1 ? unique[0] : '';
  }
  function rankings(rows) {
    const groups = new Map();
    rows.forEach(r => {
      if (!isGsc(r.school) || !r.college.trim() || !r.department.trim() || !r.publication_title.trim()) return;
      const key = `${r.college.trim().toLowerCase()}\u0000${r.department.trim().toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, {college:r.college.trim(), department:r.department.trim(), titles:new Set()});
      groups.get(key).titles.add(publicationKey(r));
    });
    const list = [...groups.values()].sort((a,b) => b.titles.size-a.titles.size || a.department.localeCompare(b.department));
    let rank = 0, last = -1;
    return list.map(r => { if (r.titles.size !== last) { rank++; last = r.titles.size; } return {...r, rank}; });
  }
  function facultyRankings(rows) {
    const groups = new Map();
    rows.forEach(r => {
      const name = r.author_name.trim(), title = r.publication_title.trim();
      if (!isGsc(r.school) || !name || !title) return;
      const key = name.toLowerCase();
      if (!groups.has(key)) groups.set(key, { name, colleges: new Set(), departments: new Set(), titles: new Set() });
      const group = groups.get(key);
      group.titles.add(publicationKey(r));
      if (r.college.trim()) group.colleges.add(r.college.trim());
      if (r.department.trim()) group.departments.add(r.department.trim());
    });
    const list = [...groups.values()].sort((a, b) => b.titles.size - a.titles.size || a.name.localeCompare(b.name));
    let rank = 0, last = -1;
    return list.map(r => { if (r.titles.size !== last) { rank++; last = r.titles.size; } return {...r, rank}; });
  }
  function publicationGroups(rows) {
    const groups = new Map();
    rows.forEach(row => {
      const key = publicationKey(row);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    });
    // A publication can have several author records; the highest ID is its
    // most recently added record. Keep the author order inside each group.
    const newestId = group => group.reduce((latest, row) => Math.max(latest, Number(row.id) || 0), 0);
    return [...groups.values()].sort((a, b) => {
      const yearA = Number(publicationYear(a[0].publication_date)) || 0;
      const yearB = Number(publicationYear(b[0].publication_date)) || 0;
      return yearB - yearA || newestId(b) - newestId(a);
    });
  }
  function prepareTableScroll(root) {
    scrollCleanup();
    const viewport = root.querySelector('.pub-table-scroll');
    if (!viewport) return;
    const frame = document.createElement('div'); frame.className = 'pub-table-frame';
    viewport.before(frame); frame.append(viewport);
    const controls = document.createElement('div'); controls.className = 'pub-scroll-controls';
    controls.innerHTML = '<div class="pub-scroll-track" role="region" aria-label="Scroll table horizontally" tabindex="0"><div></div></div>';
    frame.append(controls);
    const track = controls.querySelector('.pub-scroll-track'), spacer = track.firstElementChild;
    const controller = new AbortController(), options = { signal: controller.signal };
    let syncing = false;
    viewport.addEventListener('scroll', () => { if (!syncing) { syncing = true; track.scrollLeft = viewport.scrollLeft; syncing = false; } }, options);
    track.addEventListener('scroll', () => { if (!syncing) { syncing = true; viewport.scrollLeft = track.scrollLeft; syncing = false; } }, options);
    const update = () => {
      if (!root.isConnected || !frame.isConnected) { controller.abort(); return; }
      const nav = document.querySelector('nav.tabs');
      const navBottom = nav && !nav.hidden ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
      const overflow = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const viewportRect = viewport.getBoundingClientRect();
      controls.hidden = overflow === 0 || viewportRect.top >= window.innerHeight || viewportRect.bottom <= navBottom;
      if (!controls.hidden) {
        controls.style.left = `${Math.max(0, viewportRect.left)}px`;
        controls.style.width = `${Math.min(viewportRect.right, window.innerWidth) - Math.max(0, viewportRect.left)}px`;
        controls.style.bottom = `${Math.max(0, window.innerHeight - viewportRect.bottom - controls.offsetHeight)}px`;
      }
      spacer.style.width = `${track.clientWidth + overflow}px`;
      if (!controls.hidden) track.scrollLeft = viewport.scrollLeft;
    };
    window.addEventListener('scroll', update, { ...options, passive: true });
    window.addEventListener('resize', update, options);
    scrollCleanup = () => controller.abort();
    update();
  }
  async function deletePublication(group, status) {
    const title=group[0].publication_title || 'Untitled publication';
    if (!await omeConfirm({title:'Delete Publication?',message:`Permanently delete “${title}” and all ${group.length} author record(s)? This cannot be undone.`,action:'Delete publication',destructive:true})) return false;
    const originals=group.map(row=>({id:Number(row.id),...Object.fromEntries(fields.map(([field])=>[field,String(row[field] || '')]))}));
    await request('delete-publication',{originals,expected_status:status});
    return true;
  }
  function recordCard(group, expanded, canManage) {
    const record = group[0];
    const id = Number(record.id);
    const authors = group.filter(row => row.author_name).length;
    const details = [
      ['Publication date', record.publication_date], ['Publication venue', record.publication_venue],
      ['Volume and issue', formatVolumeIssue(record.volume_issue)], ['DOI', record.doi], ['Scopus EID', record.scopus_eid]
    ];
    return `<details class="pub-record-disclosure" data-record="${id}" ${expanded.get(id) ? 'open' : ''}>
      <summary class="pub-record-summary">
        <span class="pub-record-title"><strong>${esc(record.publication_title || 'Untitled publication')}</strong>${record.publication_venue ? `<small>${esc(record.publication_venue)}</small>` : ''}</span>
        <span class="pub-record-hint"><span>${esc(record.publication_date || 'Date unavailable')}</span><span>${authors ? `${authors} author${authors === 1 ? '' : 's'}` : 'Authors unavailable'}</span></span>
      </summary>
      <div class="pub-record-body">
        <dl class="pub-record-metadata">${details.map(([label, entry]) => `<div><dt>${esc(label)}</dt><dd>${value(entry)}</dd></div>`).join('')}</dl>
        <h3>Authors and Affiliations</h3>
        <ul class="pub-record-authors">${group.map(author => `<li><strong>${esc(author.author_name || 'Author unavailable')}</strong><span>${esc([author.school, author.college, author.department].filter(Boolean).join(' · ') || 'Affiliation unavailable')}</span></li>`).join('')}</ul>
        ${canManage ? `<div class="pub-publication-actions">
          <button type="button" class="btn pub-edit-publication" data-edit-publication="${id}">Edit publication</button>
          <button type="button" class="btn ghost pub-add-coauthors" data-add-authors="${id}">Add authors</button>
          <button type="button" class="btn ghost pub-unpublish" data-unpublish="${id}">Move to unpublished</button>
          <button type="button" class="btn danger pub-delete-publication" data-delete-publication="${id}">Delete publication</button>
        </div>` : ''}
      </div>
    </details>`;
  }
  function bindPublicationLog(root) {
    const panel = root.querySelector('#pub-history');
    const content = panel.querySelector('.pub-log-content');
    const actions = {
      'add-publication': 'Added publication', 'add-author-record': 'Added author record',
      'edit-publication': 'Updated publication', 'edit-author-record': 'Updated author record',
      'edit-matching-records': 'Updated matching records', 'delete-publication': 'Deleted publication',
      'delete-author-record': 'Deleted author record', 'move-to-unpublished': 'Moved to unpublished',
      'restore-publication': 'Restored publication', 'edit-faculty-affiliations': 'Updated faculty affiliations'
    };
    const stamp = new Intl.DateTimeFormat('en-PH', { timeZone:'Asia/Manila', dateStyle:'medium', timeStyle:'short' });
    const logFields = [...fields, ['is_unpublished','Publication Status'], ['unpublished_reason','Reason for Unpublishing']];
    let sequence = 0;
    const previous = [];
    async function load(before = '') {
      const turn = ++sequence;
      content.innerHTML = '<p role="status">Loading publication history…</p>';
      try {
        const {rows, more} = await request('history' + (before ? '&before=' + encodeURIComponent(before) : ''));
        if (turn !== sequence) return;
        content.innerHTML = `<div class="pub-log-tools"><span class="muted">Newest changes first · Philippine time</span><button type="button" class="btn ghost" data-refresh>Refresh</button></div>
          ${rows.length ? `<div class="table-wrap"><table aria-label="Publication change log"><thead><tr><th>Date and Time</th><th>Changed By</th><th>Action</th><th>Publication / Record</th><th>Recorded Data</th></tr></thead><tbody>
          ${rows.map(e => `<tr><td>${esc(stamp.format(new Date(e.created_at.replace(' ','T') + 'Z')))}</td><td>${esc(e.actor_name)}</td><td>${esc(actions[e.action_name] || e.action_name)}</td>
            <td>${e.title_count > 1 ? esc(e.title_count) + ' publication titles<br>' : e.title != null ? esc(e.title) + '<br>' : e.current_title ? 'Current title: ' + esc(e.current_title) + '<br>' : ''}<small>Record #${esc(e.record_ref)}</small></td><td>${e.title != null ? `<button type="button" class="btn ghost" aria-expanded="false" data-event="${esc(e.id)}">View changes</button>` : 'Earlier log · values unavailable'}</td></tr>`).join('')}
          </tbody></table></div>` : '<p>No publication changes have been logged.</p>'}
          <div class="pub-log-tools">${previous.length ? '<button type="button" class="btn ghost" data-newer>Newer entries</button>' : ''}${more ? '<button type="button" class="btn ghost" data-older>Older entries</button>' : ''}</div>`;
        content.querySelector('[data-refresh]').onclick = () => { previous.length = 0; load(); };
        const newer = content.querySelector('[data-newer]'), older = content.querySelector('[data-older]');
        if (newer) newer.onclick = () => load(previous.pop());
        if (older) older.onclick = () => { previous.push(before); load(rows[rows.length - 1].id); };
      } catch (error) {
        if (turn !== sequence) return;
        content.innerHTML = `<p role="alert">${esc(error.message)}</p><button class="btn ghost" type="button">Retry</button>`;
        content.querySelector('button').onclick = () => load(before);
      }
    }
    function showValue(row, key) {
      if (!row) return '—';
      if (key === 'is_unpublished') return Number(row[key]) ? 'Unpublished' : 'Active';
      return esc(row[key] || '—');
    }
    content.addEventListener('click', async event => {
      const button = event.target.closest('[data-event]');
      if (!button) return;
      const tr = button.closest('tr');
      if (button.getAttribute('aria-expanded') === 'true') {
        tr.nextElementSibling.remove();
        button.setAttribute('aria-expanded','false');
        button.textContent = 'View changes';
        return;
      }
      button.disabled = true;
      const detail = document.createElement('tr');
      try {
        const result = await request('history&event=' + encodeURIComponent(button.dataset.event));
        const blocks = result.rows.map(row => {
          const record = row.after || row.before;
          const changed = logFields.filter(([key]) => row.before?.[key] !== row.after?.[key]);
          return `<section><h4>${esc(record.publication_title)} · ${esc(record.author_name || 'Unnamed author')} (#${esc(row.id)})</h4>
            <table><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>${changed.map(([key,label]) =>
              `<tr><th scope="row">${esc(label)}</th><td>${showValue(row.before,key)}</td><td>${showValue(row.after,key)}</td></tr>`).join('')}</tbody></table></section>`;
        });
        detail.innerHTML = `<td colspan="5" class="pub-log-detail">${blocks.join('')}</td>`;
      } catch (error) {
        detail.innerHTML = `<td colspan="5" role="alert">${esc(error.message)} Close and reopen to retry.</td>`;
      }
      tr.after(detail);
      button.disabled = false;
      button.setAttribute('aria-expanded','true');
      button.textContent = 'Hide changes';
    });
    const refresh = () => { previous.length = 0; load(); };
    panel.addEventListener('toggle', () => { if (panel.open) refresh(); });
    let timer;
    panel.addEventListener('publication-saved', () => {
      clearTimeout(timer);
      if (panel.open) timer = setTimeout(() => { if (panel.isConnected && panel.open) refresh(); }, 350);
    });
  }

  function drawList(root, manage = false) {
    scrollCleanup();
    const canManage=manage && data.canEdit;
    root.innerHTML = header(manage?'Manage Publication Data':'Scopus-Indexed Publications', manage?(canManage?'Add, update, or delete publication author records.':'Read-only access to publication records.'):'Explore publication records and their authors and affiliations.', canManage ? '<button class="btn" id="pub-add" type="button">Add publication</button><button class="btn" id="pub-scopus-open" type="button">Review Scopus CSV</button><a class="btn btn-outline" href="#/publications-unpublished">Unpublished publications</a><a class="btn btn-outline" href="#/publications">View publications</a>' : data.canEdit?'<a class="btn" href="#/publications-manage">Manage data</a>':'') + `
      ${canManage ? '<details id="pub-history" class="card"><summary>Publication Change Log</summary><div class="pub-log-content"></div></details>' : ''}
      <form class="ome-filter-panel" id="pub-filter-form" role="search" aria-label="Find publications">
        <div class="ome-filter-fields pub-primary-filters">
          <label>Search publications<input id="pub-search" type="search" placeholder="Title, author, DOI, or EID" autocomplete="off"></label>
          <label>Publication date or year<input id="filter-publication_date" data-filter="publication_date" type="search" placeholder="e.g. 2026" autocomplete="off"></label>
        </div>
        <details class="ome-more-filters pub-filter-details"><summary>More Filters</summary><div class="ome-filter-fields">
          <label>College / Domain<select id="filter-college" data-filter="college">${selectOptions(collegeChoices(), 'All colleges / domains')}</select></label>
          <label>Department / Laboratory<select id="filter-department" data-filter="department" disabled>${selectOptions([], 'Select a college / domain first')}</select></label>
        </div></details>
        <div class="ome-filter-actions">
          <button id="pub-apply" class="btn" type="submit">Apply filters</button>
          <button id="pub-clear" class="btn ghost" type="button" disabled>Clear filters</button>
        </div>
      </form>
      ${canManage ? '<div id="pub-scopus-review"></div>' : ''}
      <div class="pub-result-toolbar"><div id="pub-count"></div><button class="btn ghost" id="pub-export" type="button">Export to Excel</button></div><div id="pub-list" class="pub-list"></div><dialog id="pub-dialog" class="kpi-dialog"></dialog><dialog id="pub-export-dialog" class="pub-export-dialog" aria-labelledby="pub-export-title"></dialog>`;
    if (canManage) bindPublicationLog(root);
    const list = root.querySelector('#pub-list'), count = root.querySelector('#pub-count');
    const filterForm = root.querySelector('#pub-filter-form'), search = root.querySelector('#pub-search');
    const fieldFilters = [...filterForm.querySelectorAll('[data-filter]')];
    let page = 1, matchedGroups = [];
    let appliedQuery = '', appliedFilters = filterFields.map(([key]) => [key, '']);
    let rankingScope = false, rankingAffiliation = null;
    const collegeSelect = root.querySelector('#filter-college'), departmentSelect = root.querySelector('#filter-department');
    function updateDepartments(selected = '') {
      departmentSelect.innerHTML = selectOptions(departmentChoices(collegeSelect.value), collegeSelect.value ? 'All departments/laboratories' : 'Select a college/domain first');
      departmentSelect.disabled = !collegeSelect.value;
      const option = [...departmentSelect.options].find(item => normalized(item.value) === normalized(selected));
      departmentSelect.value = option?.value || '';
    }
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    function clearRankingLink() {
      if (['gsc','dashboard'].includes(new URLSearchParams(location.hash.split('?')[1] || '').get('scope'))) {
        try { history.replaceState(history.state, '', '#/publications'); } catch (_) { /* Keep filtering usable if the browser restricts history changes. */ }
      }
    }
    if (params.get('scope') === 'dashboard') {
      const college = [...collegeSelect.options].find(item => normalized(item.value) === normalized(canonicalCollege(params.get('college') || '')));
      if (college && params.get('college')) { collegeSelect.value = college.value; updateDepartments(canonicalDepartment(params.get('college'), params.get('department') || '')); }
      root.querySelector('#filter-publication_date').value = params.get('year') || '';
      appliedFilters = [['publication_date', normalized(params.get('year'))], ['college', normalized(collegeSelect.value)], ['department', normalized(departmentSelect.value)]];
      rankingScope = true;
      root.querySelector('.pub-filter-details').open = Boolean(collegeSelect.value);
    }
    if (params.get('scope') === 'gsc' && params.get('college') && params.get('department')) {
      const college = [...collegeSelect.options].find(item => normalized(item.value) === normalized(canonicalCollege(params.get('college'))));
      const matchingRanking = data.rows.some(row => isGsc(row.school) && normalized(row.college) === normalized(params.get('college')) && normalized(row.department) === normalized(params.get('department')));
      if (matchingRanking) {
        if (college) {
          collegeSelect.value = college.value;
          updateDepartments(canonicalDepartment(params.get('college'), params.get('department')));
        }
        root.querySelector('#filter-publication_date').value = params.get('year') || '';
        appliedFilters = [['publication_date', normalized(params.get('year'))], ['college', normalized(params.get('college'))], ['department', normalized(params.get('department'))]];
        rankingScope = true;
        rankingAffiliation = { college: normalized(params.get('college')), department: normalized(params.get('department')) };
        root.querySelector('.pub-filter-details').open = true;
      }
    }
    const expanded = new Map();
    function updateClearButton() {
      root.querySelector('#pub-clear').disabled = !rankingScope && !appliedQuery && !search.value.trim()
        && !fieldFilters.some(input => input.value.trim()) && !appliedFilters.some(([, term]) => term);
    }
    function filter() {
      const query = appliedQuery, filters = appliedFilters;
      updateClearButton();
      const groups = publicationGroups(data.rows);
      const matched = groups.filter(group => group.some(r => (!rankingScope || isGsc(r.school)) && fields.some(([key]) => String(r[key] || '').toLowerCase().includes(query)) && filters.every(([key, term]) => {
        if (!term) return true;
        if (key === 'college') return rankingAffiliation ? normalized(r.college) === rankingAffiliation.college : normalized(canonicalCollege(r.college)) === term;
        if (key === 'department') return rankingAffiliation ? normalized(r.department) === rankingAffiliation.department : normalized(canonicalDepartment(r.college, r.department)) === term;
        if (rankingScope && /^\d{4}$/.test(term)) return publicationYear(r.publication_date) === term;
        return normalized(r[key]).includes(term);
      })));
      matchedGroups = matched;
      root.querySelector('#pub-export').disabled = !matched.length;
      page = Math.min(page, Math.max(1, Math.ceil(matched.length / pageSize)));
      const start = (page - 1) * pageSize, rows = matched.slice(start, start + pageSize);
      const range = matched.length ? `Showing ${start + 1}–${start + rows.length} of ${matched.length} publications` : 'No matching publications';
      const applied = filters.filter(([, term]) => term).map(([key, term]) => {
        const control = root.querySelector(`[data-filter="${key}"]`);
        const selected = [...(control.options || [])].find(option => normalized(option.value) === term);
        return selected?.textContent || term;
      });
      count.innerHTML = OMEUI.context(range, [rankingScope ? 'MSU–General Santos' : '', query ? `Search “${query}”` : '', ...applied]);
      list.innerHTML = rows.length ? `<div class="card pub-record-list">${rows.map(group => recordCard(group, expanded, canManage)).join('')}</div>${pagination(page, matched.length)}`
        : '<div class="card pub-empty">No records found. Try a different search or clear the filters.</div>';
    }
    const exportDialog = root.querySelector('#pub-export-dialog');
    const exportColumns = [...pubFields, ...authorFields];
    root.querySelector('#pub-export').addEventListener('click', () => {
      exportDialog.innerHTML = `<form method="dialog" class="pub-export-form"><div class="pub-export-head"><div><h2 id="pub-export-title">Export Publications</h2><p>Choose the columns to include in the Excel file.</p></div><button class="pub-export-close" type="button" aria-label="Close export options">×</button></div><p class="pub-export-scope">Exporting all ${matchedGroups.length} matching publications. Every author is included on a separate row.</p><fieldset><legend>Columns to Export</legend><div class="pub-export-columns">${exportColumns.map(([key,label]) => `<label><input type="checkbox" name="column" value="${esc(key)}" checked> <span>${esc(label)}</span></label>`).join('')}</div></fieldset><p class="pub-export-error" role="alert" aria-live="assertive"></p><div class="pub-export-actions"><button class="btn btn-outline pub-export-cancel" type="button">Cancel</button><button class="btn pub-export-download" type="submit">Download Excel</button></div></form>`;
      exportDialog.querySelector('.pub-export-close').onclick = () => exportDialog.close();
      exportDialog.querySelector('.pub-export-cancel').onclick = () => exportDialog.close();
      const form = exportDialog.querySelector('form'), download = form.querySelector('.pub-export-download'), error = form.querySelector('.pub-export-error');
      const update = () => { download.disabled = !form.querySelector('[name="column"]:checked'); };
      form.addEventListener('change', update);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const selected = new Set([...form.querySelectorAll('[name="column"]:checked')].map(input => input.value));
        const chosen = exportColumns.filter(([key]) => selected.has(key));
        if (!chosen.length) return;
        download.disabled = true; error.textContent = '';
        try {
          const load = src => new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = new URL(src, document.baseURI).href; script.onload = resolve; script.onerror = () => reject(new Error('The Excel export files could not be loaded. Check the uploaded website files.')); document.head.append(script); });
          if (!window.JSZip) await load('vendor/jszip/jszip.min.js');
          if (!window.PublicationsExcel) await load('js/publications-excel.js?v=20261115-compact-v4');
          const widths = {publication_title:55,publication_date:20,publication_venue:48,volume_issue:22,doi:34,scopus_eid:28,author_name:32,school:36,college:38,department:38};
          const columns = chosen.map(([key,label]) => ({key, label, width:widths[key] || 30}));
          const rows = matchedGroups.flatMap(group => group.map(row => chosen.map(([key]) => String(key === 'volume_issue' ? formatVolumeIssue(row[key]) : (row[key] ?? '')))));
          const scope = [`${matchedGroups.length} matching publications`, appliedQuery ? `Search: ${appliedQuery}` : '', ...appliedFilters.filter(([,term]) => term).map(([key,term]) => `${fields.find(([field]) => field === key)?.[1] || key}: ${term}`), rankingScope ? 'MSU–General Santos selection' : ''].filter(Boolean).join(' · ');
          const blob = await window.PublicationsExcel.create({columns, rows, scope, groupSizes:matchedGroups.map(group => group.length)});
          const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = 'scopus-indexed-publications.xlsx'; document.body.append(link); link.click(); setTimeout(() => { link.remove(); URL.revokeObjectURL(url); }, 60000);
          exportDialog.close();
        } catch (cause) { error.textContent = cause.message || 'Could not create the Excel file. Please try again.'; }
        finally { update(); }
      });
      exportDialog.showModal(); exportDialog.querySelector('.pub-export-close').focus();
    });
    filterForm.addEventListener('input', updateClearButton);
    collegeSelect.addEventListener('change', () => { updateDepartments(); updateClearButton(); });
    filterForm.addEventListener('submit', event => {
      event.preventDefault();
      appliedQuery = normalized(search.value);
      appliedFilters = fieldFilters.map(input => [input.dataset.filter, normalized(input.value)]);
      rankingAffiliation = null;
      page = 1;
      expanded.clear();
      filter();
    });
    root.querySelector('#pub-clear').addEventListener('click', () => {
      filterForm.reset();
      appliedQuery = '';
      appliedFilters = filterFields.map(([key]) => [key, '']);
      updateDepartments();
      rankingScope = false;
      rankingAffiliation = null;
      clearRankingLink();
      page = 1;
      expanded.clear();
      filter();
      search.focus({ preventScroll: true });
    });
    list.addEventListener('click', event => { const button = event.target.closest('[data-page]'); if (!button || button.disabled) return; page += button.dataset.page === 'next' ? 1 : -1; filter(); });
    list.addEventListener('toggle', event => {
      const record = event.target.closest('.pub-record-disclosure');
      if (record?.isConnected) expanded.set(Number(record.dataset.record), record.open);
    }, true);
    filter();
    if (canManage) {
      async function setPublicationStatus(group, target, reason = '') {
        await request('set-publication-status', { ids:group.map(r=>Number(r.id)), expected_status:target==='unpublished'?'active':'unpublished', status:target, reason });
        data=await request('data'); filter(); scopus.refresh();
        count.querySelector('[role="status"]').append(' · Publication moved to unpublished.');
      }
      const saved = () => { filter(); count.querySelector('[role="status"]').append(' · Record saved.'); scopus.refresh(); };
      const scopus = window.OME.scopusReview.mount({ container: root.querySelector('#pub-scopus-review'), open: root.querySelector('#pub-scopus-open'), getGroups: () => [...publicationGroups(data.rows || []), ...publicationGroups(data.unpublished || [])], isRelevant: group => group.some(row => isGsc(row.school)), archive: group => setPublicationStatus(group, 'unpublished', 'Not found in Scopus CSV; verified manually.'), apply: async (action, body) => { await request(action, body); data = await request('data'); filter(); }, review: async (group, draft, afterSave) => { if (group && Number(group[0].is_unpublished)) { if (await omeConfirm({title:'Open Unpublished Publication?',message:'This publication is unpublished. Open Unpublished Publications to restore it.',action:'Open unpublished publications'})) location.hash='#/publications-unpublished'; return; } addPublication(root, () => { saved(); if (afterSave) afterSave(); }, group ? group[0] : null, group, draft); } });
      root.querySelector('#pub-add').addEventListener('click', () => addPublication(root, saved));
      list.addEventListener('click', async event => {
        const publicationButton = event.target.closest('[data-edit-publication]'), addAuthorsButton = event.target.closest('[data-add-authors]'), deletePublicationButton = event.target.closest('[data-delete-publication]');
        const unpublishButton = event.target.closest('[data-unpublish]');
        if (unpublishButton) {
          const group=publicationGroups(data.rows).find(items=>Number(items[0].id)===Number(unpublishButton.dataset.unpublish)); if(!group)return;
          const reason=prompt('Move this publication and all of its authors to Unpublished Publications? You may enter a reason (optional):', ''); if(reason===null)return;
          if(reason.length>500){alert('The reason must be 500 characters or fewer.');return;}
          unpublishButton.disabled=true; try { await setPublicationStatus(group,'unpublished',reason); } catch(error) { alert(error.message); unpublishButton.disabled=false; } return;
        }
        if (publicationButton) { const group=publicationGroups(data.rows).find(items => Number(items[0].id)===Number(publicationButton.dataset.editPublication)); if (group) addPublication(root, saved, group[0], group); }
        if (addAuthorsButton) { const row = data.rows.find(r => Number(r.id) === Number(addAuthorsButton.dataset.addAuthors)); if (row) addPublication(root, saved, row); }
        if (deletePublicationButton) {
          const group=publicationGroups(data.rows).find(items=>Number(items[0].id)===Number(deletePublicationButton.dataset.deletePublication));
          if(!group)return;
          deletePublicationButton.disabled=true;let deleted=false;
          try { deleted=await deletePublication(group,'active'); if(!deleted){deletePublicationButton.disabled=false;return;} }
          catch(error) { alert(error.message);deletePublicationButton.disabled=false;return; }
          try { data=await request('data');filter();scopus.refresh();count.querySelector('[role="status"]').append(' · Publication permanently deleted.'); }
          catch(error) { alert('The publication was deleted, but the list could not be refreshed. Reload the page.'); }
        }

      });
    }
  }
  function addPublication(root, onSave, publication = null, editGroup = null, draft = null) {
    const dialog = root.querySelector('#pub-dialog');
    const authors = [...new Set(data.rows.map(r => r.author_name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    dialog.setAttribute('aria-labelledby', 'pub-dialog-title');
    dialog.innerHTML = `<form id="pub-multiple-form" data-editor-form><div class="pub-dialog-head"><h2 id="pub-dialog-title">${editGroup ? 'Edit Publication' : publication ? 'Add Authors to Publication' : 'Add Publication'}</h2><p>${editGroup ? 'Update the publication details and its authors together. Changes apply only to this publication.' : 'Enter the publication details once, then add each author and their affiliation.'}</p></div><div class="pub-form-grid">${pubFields.map(([key, label, max]) => `<label>${esc(label)}${key === 'publication_title' ? ' *' : ''}<textarea name="${key}" maxlength="${max}" rows="${key === 'publication_date' || key === 'volume_issue' ? 1 : 2}" ${key === 'volume_issue' ? 'placeholder="e.g. Vol. 12, No. 3"' : ''} ${key === 'publication_title' ? 'required aria-describedby="pub-title-warning"' : ''} ${publication && !editGroup ? 'readonly' : ''}>${esc(draft?.[key] ?? publication?.[key] ?? '')}</textarea>${key === 'publication_title' ? '<span id="pub-title-warning" class="pub-title-warning" role="status" aria-live="polite" hidden></span>' : ''}</label>`).join('')}</div><datalist id="pub-author-options">${authors.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist><div id="pub-author-list" class="pub-author-list"></div><div class="pub-author-add"><button class="btn btn-outline" type="button" id="pub-add-author">+ Add another author</button></div><p class="pub-form-error" role="alert"></p><div class="pub-dialog-actions"><button class="btn btn-outline" type="button" id="pub-cancel">Cancel</button><button class="btn" type="submit">Save publication</button></div></form>`;
    const list = dialog.querySelector('#pub-author-list'), add = dialog.querySelector('#pub-add-author');
    if (editGroup && new Set(editGroup.map(row => String(row.volume_issue || '').trim())).size > 1) { const warning=dialog.querySelector('#pub-title-warning'); warning.hidden=false; warning.textContent='Author records have different volume or issue values. Review this field before saving one value for the whole publication.'; }
    if (!publication) {
      const title = dialog.querySelector('[name="publication_title"]'), warning = dialog.querySelector('#pub-title-warning');
      let existing = [...data.rows, ...(data.unpublished || [])];
      const titleKey = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
      function checkTitle() {
        const key = titleKey(title.value);
        const match = key && existing.find(row => titleKey(row.publication_title) === key);
        warning.hidden = !match;
        warning.textContent = match ? 'A publication with this title already exists' + (match.publication_date ? ` (date: ${match.publication_date})` : '') + '. Check the existing record before saving; you can add authors to it from Manage Publication Data.' : '';
      }
      title.addEventListener('input', checkTitle);
      request('data').then(fresh => { if (title.isConnected && Array.isArray(fresh.rows)) { existing = [...fresh.rows, ...(fresh.unpublished || [])]; checkTitle(); } }).catch(() => { /* Use the records already loaded for this page. */ });
    }
    function renumber() {
      const rows = [...list.querySelectorAll('[data-author-row]')];
      rows.forEach((section, index) => { section.querySelector('legend').textContent = `Author ${index + 1}`; section.querySelector('[data-remove-author]').hidden = rows.length === 1; section.querySelector('[data-remove-author]').setAttribute('aria-label', `Remove author ${index + 1}`); });
      add.disabled = rows.length >= (editGroup ? 200 : 50);
    }
    let authorSequence = 0;
    function addAuthor(record = null) {
      if (list.children.length >= (editGroup ? 200 : 50)) return;
      const authorId = ++authorSequence;
      const section = document.createElement('fieldset'); section.dataset.authorRow = ''; section.className = 'pub-author-row';
      section.innerHTML = `<legend>Author</legend><div class="pub-form-grid pub-author-grid">${authorFields.map(([key,label,max]) => `<label>${esc(label)}${key === 'author_name' ? ' *' : ''}<input name="${key}" maxlength="${max}" ${key === 'author_name' ? 'list="pub-author-options" required autocomplete="off"' : key === 'college' ? `list="pub-college-${authorId}"` : key === 'department' ? `list="pub-department-${authorId}"` : ''}></label>`).join('')}</div><datalist id="pub-college-${authorId}">${collegeChoices().map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist><datalist id="pub-department-${authorId}"></datalist><button class="btn btn-outline pub-remove-author" data-remove-author type="button">Remove author</button>`;
      section.dataset.recordId = String(record?.id || 0);
      if (record) authorFields.forEach(([key]) => { section.querySelector(`[name="${key}"]`).value = record[key] || ''; });
      list.append(section); renumber();
      const collegeInput=section.querySelector('[name="college"]'), departmentList=section.querySelector(`#pub-department-${authorId}`);
      const updateSuggestions=()=>{departmentList.innerHTML=departmentChoices(collegeInput.value).map(name=>`<option value="${esc(name)}"></option>`).join('');};
      collegeInput.addEventListener('input',updateSuggestions);updateSuggestions();
      section.querySelector('[name="author_name"]').addEventListener('change', event => {
        const matches = data.rows.filter(r => r.author_name === event.target.value.trim());
        if (!matches.length) return;
        ['school', 'college', 'department'].forEach(key => { const variants = [...new Set(matches.map(r => r[key]))]; const input = section.querySelector(`[name="${key}"]`); if (variants.length === 1 && !input.value.trim()) input.value = variants[0]; });
        updateSuggestions();
      });
    }
    if (editGroup) editGroup.forEach(row => addAuthor(row));
    else if (draft?.authors?.length) {
      draft.authors.slice(0, 50).forEach(name => addAuthor({author_name:name}));
      if (draft.authors.length > 50) {
        const notice = document.createElement('p');
        notice.textContent = `This CSV row has ${draft.authors.length} authors. The form includes the first 50. After saving, use Add authors to enter the remaining names.`;
        list.before(notice);
      }
    } else addAuthor();
    add.addEventListener('click', () => { addAuthor(); list.lastElementChild.querySelector('[name="author_name"]').focus(); });
    list.addEventListener('click', event => { const button = event.target.closest('[data-remove-author]'); if (!button || list.children.length <= 1) return; button.closest('[data-author-row]').remove(); renumber(); });
    dialog.querySelector('#pub-cancel').onclick = () => dialog.close();
    dialog.querySelector('form').onsubmit = async event => {
      event.preventDefault(); const form = event.currentTarget, button = form.querySelector('[type="submit"]');
      const body = Object.fromEntries(pubFields.map(([key]) => [key, form.elements[key].value]));
      if (draft && !editGroup && !publication) body.import_guard = true;
      body.authors = [...list.querySelectorAll('[data-author-row]')].map(section => ({ ...(editGroup ? {id:Number(section.dataset.recordId || 0)} : {}), ...Object.fromEntries(authorFields.map(([key]) => [key, section.querySelector(`[name="${key}"]`).value])) }));
      if (editGroup) { const kept=new Set(body.authors.map(author=>author.id)); const removed=editGroup.filter(row=>!kept.has(Number(row.id))); if (removed.length && !await omeConfirm({title:'Remove Authors from Publication?',message:`Remove ${removed.length} author record${removed.length===1?'':'s'} from this publication when you save?`,action:'Remove authors',destructive:true})) return; body.originals=editGroup.map(row=>({id:Number(row.id),...Object.fromEntries(fields.map(([key])=>[key,String(row[key] || '')]))})); }
      button.disabled = true;
      try { await request(editGroup ? 'update-publication' : 'save-publication', body); } catch (error) { form.querySelector('.pub-form-error').textContent = error.message; button.disabled = false; return; }
      dialog.close();
      try { data = await request('data'); onSave(); } catch (error) { alert('The publication was saved, but the list could not be refreshed. Reload the page to see it.'); }
    };
    dialog.showModal();
  }
  function edit(root, row = {}, onSave) {
    const dialog = root.querySelector('#pub-dialog');
    const authors = [...new Set(data.rows.map(r => r.author_name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    dialog.setAttribute('aria-labelledby', 'pub-dialog-title');
    dialog.innerHTML = `<form id="pub-form" data-editor-form><div class="pub-dialog-head"><h2 id="pub-dialog-title">${row.id ? 'Edit Author Record' : 'Add Author Record'}</h2><p>Enter one record per author. Use the same title, date and venue for coauthors.</p><p>${row.id ? 'Choose whether changes to shared details apply to this record or matching publication records. Title and date always apply only to this record.' : 'Start typing an author name to select a saved author.'}</p></div><div class="pub-form-grid">${fields.map(([key,label,max]) => `<label>${esc(label)}${key === 'publication_title' ? ' *' : ''}${key === 'author_name' ? `<input name="author_name" list="pub-author-options" maxlength="${max}" value="${esc(row[key] || '')}" autocomplete="off"><datalist id="pub-author-options">${authors.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>` : `<textarea name="${key}" maxlength="${max}" rows="${key === 'publication_title' || key === 'publication_venue' ? 2 : 1}" ${key === 'volume_issue' ? 'placeholder="e.g. Vol. 12, No. 3"' : ''} ${key === 'publication_title' ? 'required' : ''}>${esc(row[key] || '')}</textarea>`}</label>`).join('')}</div>${row.id?'<fieldset class="record-scope" hidden><legend>Apply Shared-Detail Changes To</legend><label><input type="radio" name="update_scope" value="record" checked> Only this author record</label><label><input type="radio" name="update_scope" value="matching"> This record and all matching publication records</label><p class="pub-change-preview" aria-live="polite"></p></fieldset>':''}<p class="pub-form-error" role="alert"></p><div class="pub-dialog-actions"><button class="btn btn-outline" type="button" id="pub-cancel">Cancel</button><button class="btn" type="submit">Save record</button></div></form>`;
    const sharedFields = fields.slice(2, 8).filter(([key]) => key !== 'volume_issue');
    if (row.id) {
      const preview = () => {
        const changes = sharedFields.filter(([key]) => row[key] && dialog.querySelector(`[name="${key}"]`).value.trim() !== row[key]);
        const block=dialog.querySelector('.record-scope');
        block.hidden=!changes.length;block.querySelector('[value="record"]').checked=true;
        dialog.querySelector('.pub-change-preview').textContent = changes.length ? 'If all matching records are selected, exact previous values will be replaced independently in all publication records. Other matching records: ' + changes.map(([key, label]) => `${label}: ${data.rows.filter(r => Number(r.id)!==Number(row.id) && r[key] === row[key]).length}`).join('; ') + '. Counts may change before saving.' : '';
      };
      sharedFields.forEach(([key]) => dialog.querySelector(`[name="${key}"]`).addEventListener('input', preview));
    }
    if (!row.id) dialog.querySelector('[name="author_name"]').addEventListener('change', event => {
      const matches = data.rows.filter(r => r.author_name === event.target.value.trim());
      if (!matches.length) return;
      ['school', 'college', 'department'].forEach(key => {
        const variants = [...new Set(matches.map(r => r[key]))];
        const input = dialog.querySelector(`[name="${key}"]`);
        if (variants.length === 1 && !input.value.trim()) input.value = variants[0];
      });
    });
    dialog.querySelector('#pub-cancel').onclick = () => dialog.close();
    dialog.querySelector('form').onsubmit = async event => {
      event.preventDefault(); const form = event.currentTarget, button = form.querySelector('[type=submit]');
      const body = Object.fromEntries(new FormData(form)); body.id = Number(row.id || 0); if (row.id) {body.original_values = Object.fromEntries([...sharedFields, ['volume_issue']].map(([key]) => [key, row[key] || '']));body.update_scope=body.update_scope||'record';} button.disabled = true;
      try { await request('save', body); data = await request('data'); dialog.close(); onSave(); }
      catch (error) { form.querySelector('.pub-form-error').textContent = error.message; button.disabled = false; }
    };
    dialog.showModal();
  }
  function rankingLink(row, year) {
    const params = new URLSearchParams({ scope: 'gsc', college: row.college, department: row.department });
    if (year) params.set('year', year);
    return '#/publications?' + params.toString();
  }
  function drawRankings(root, year = '') {
    const years = [...new Set(data.rows.map(r => publicationYear(r.publication_date)).filter(Boolean))].sort((a, b) => Number(b) - Number(a));
    const list = rankings(year ? data.rows.filter(r => publicationYear(r.publication_date) === year) : data.rows);
    root.innerHTML = header('Department Rankings', 'Compare MSU-GSC departments by their Scopus-indexed publications.', '<a class="btn" href="#/publications">View publications</a>') + `<form class="card pub-year-filter" id="pub-year-form"><label for="pub-ranking-year">Publication year</label><select id="pub-ranking-year"><option value="">All years</option>${years.map(y => `<option value="${y}" ${year === y ? 'selected' : ''}>${y}</option>`).join('')}</select><button class="btn" type="submit">Apply year</button></form><div id="pub-year-results" aria-live="polite">${list.length ? `<div class="card pub-table-scroll" role="region" aria-label="Department rankings table, scroll horizontally to see all columns" tabindex="0"><table class="pub-table pub-rankings-table"><caption class="pub-visually-hidden">Department Rankings by Number of Publications${year ? ' in ' + year : ''}</caption><thead><tr><th scope="col">College</th><th scope="col">Department/Laboratory</th><th scope="col">Number of Publications</th><th scope="col">Ranking</th></tr></thead><tbody>${list.map(r => `<tr><td>${esc(r.college)}</td><th scope="row">${esc(r.department)}</th><td>${r.titles.size}</td><td>${r.rank}</td></tr>`).join('')}</tbody></table></div>` : `<div class="card pub-empty">No eligible department records${year ? ' for ' + year : ' yet'}.</div>`}</div>`;
    root.querySelector('#pub-year-form').addEventListener('submit', event => { event.preventDefault(); const selected = root.querySelector('#pub-ranking-year').value; drawRankings(root, selected); root.querySelector('#pub-ranking-year').focus(); });
    root.querySelectorAll('.pub-rankings-table tbody tr').forEach((row, index) => {
      const link = document.createElement('a');
      link.href = rankingLink(list[index], year);
      link.textContent = list[index].department;
      row.querySelector('th').replaceChildren(link);
      row.addEventListener('click', event => { if (!event.target.closest('a')) location.hash = link.hash; });
    });
    prepareTableScroll(root);
  }
  function drawFacultyRankings(root) {
    const eligible = data.rows.filter(row => isGsc(row.school) && row.author_name.trim() && row.publication_title.trim());
    const years = uniqueOptions(eligible.map(row => publicationYear(row.publication_date))).sort((a, b) => Number(b) - Number(a));
    const colleges = uniqueOptions(eligible.map(row => canonicalCollege(row.college)));
    root.innerHTML = header('Faculty Rankings', 'Compare MSU-GSC authors by their Scopus-indexed publications.', '<a class="btn" href="#/publications">View publications</a>') + `
      <form class="ome-filter-panel" id="pub-faculty-filter" role="search" aria-label="Faculty Ranking Filters">
        <div class="ome-filter-fields">
          <label>Publication Year<select name="year">${selectOptions(years, 'All Years')}</select></label>
          <label>College / Institute<select name="college">${selectOptions(colleges, 'All Colleges / Institutes')}</select></label>
          <label>Department / Laboratory<select name="department"></select></label>
          <label>Faculty Name<input type="search" name="author" placeholder="Search Faculty" maxlength="255"></label>
        </div>
        <div class="ome-filter-actions"><button class="btn" type="submit">Apply Filters</button><button class="btn ghost" type="button" data-clear-faculty>Clear Filters</button></div>
      </form>
      <p class="muted small">Based on author affiliations in publication records. Faculty status is not recorded separately. Ties share a rank. Ranks reflect the selected year and affiliations. Faculty name searches keep those ranks.</p>
      <div id="pub-faculty-context" role="status"></div><div id="pub-faculty-results"></div>`;
    const form = root.querySelector('#pub-faculty-filter');
    const { year, college, department, author } = form.elements;
    function updateDepartments() {
      const previous = department.value;
      const choices = uniqueOptions(eligible.filter(row => (!year.value || publicationYear(row.publication_date) === year.value) &&
        (!college.value || canonicalCollege(row.college) === college.value)).map(row => canonicalDepartment(row.college, row.department)));
      department.innerHTML = selectOptions(choices, 'All Departments / Laboratories');
      department.value = choices.includes(previous) ? previous : '';
    }
    function render() {
      const applied = { year: year.value, college: college.value, department: department.value, author: author.value.trim() };
      O.writeFilters(applied);
      const scoped = eligible.filter(row => (!applied.year || publicationYear(row.publication_date) === applied.year) &&
        (!applied.college || canonicalCollege(row.college) === applied.college) &&
        (!applied.department || canonicalDepartment(row.college, row.department) === applied.department));
      const ranked = facultyRankings(scoped);
      const list = ranked.filter(row => normalized(row.name).includes(normalized(applied.author)));
      root.querySelector('#pub-faculty-context').innerHTML = OMEUI.context(`${list.length} of ${ranked.length} faculty`,
        [applied.year || 'All Years', applied.college || 'All Colleges / Institutes', applied.department || 'All Departments / Laboratories', applied.author]);
      root.querySelector('#pub-faculty-results').innerHTML = list.length ? `
        <div class="card pub-table-scroll" role="region" aria-label="Faculty rankings table, scroll horizontally to see all columns" tabindex="0">
          <table class="pub-table pub-faculty-table"><caption class="pub-visually-hidden">Faculty Rankings by Number of Publications${applied.year ? ' in ' + esc(applied.year) : ''}</caption>
            <thead><tr><th scope="col">Faculty</th><th scope="col">College / Institute</th><th scope="col">Department / Laboratory</th><th scope="col" class="num">Number of Publications</th><th scope="col" class="num">Ranking</th></tr></thead>
            <tbody>${list.map(row => `<tr><th scope="row">${esc(row.name)}</th><td>${row.colleges.size ? [...row.colleges].map(esc).join('<br>') : '—'}</td><td>${row.departments.size ? [...row.departments].map(esc).join('<br>') : '—'}</td><td class="num">${row.titles.size}</td><td class="num">${row.rank}</td></tr>`).join('')}</tbody>
          </table>
        </div>` : '<div class="card pub-empty">No faculty match these filters. Adjust the filters or select Clear Filters.</div>';
      prepareTableScroll(root);
    }
    year.addEventListener('change', updateDepartments);
    college.addEventListener('change', updateDepartments);
    form.addEventListener('submit', event => { event.preventDefault(); render(); });
    root.querySelector('[data-clear-faculty]').addEventListener('click', () => {
      form.reset();
      updateDepartments();
      render();
    });
    const linked = O.readFilters({ year: '', college: '', department: '', author: '' });
    year.value = years.includes(linked.year) ? linked.year : '';
    college.value = colleges.includes(linked.college) ? linked.college : '';
    updateDepartments();
    department.value = [...department.options].some(option => option.value === linked.department) ? linked.department : '';
    author.value = linked.author;
    render();
  }
  function drawDashboard(root) {
    const eligible=data.rows.filter(r=>isGsc(r.school)&&String(r.publication_title||'').trim());
    const years=uniqueOptions(eligible.map(r=>publicationYear(r.publication_date)).filter(Boolean)).sort((a,b)=>Number(b)-Number(a));
    const colleges=uniqueOptions(eligible.map(r=>canonicalCollege(r.college)).filter(Boolean));
    let applied={year:'',college:'',department:''},facultySearch='',facultySort='count',facultyPage=1;
    root.innerHTML=header('Publications Summary Dashboard','Explore MSU–General Santos publication activity by year, college, department, and author.','<a class="btn" href="#/publications">View publications</a>')+`
      <form class="ome-filter-panel" id="pub-dashboard-filter"><div class="ome-filter-fields"><label>Publication year<select name="year"><option value="">All years</option>${years.map(y=>`<option value="${esc(y)}">${esc(y)}</option>`).join('')}</select></label><label>College / Domain<select name="college">${selectOptions(colleges,'All colleges / domains')}</select></label></div>${OMEUI.moreFilters(`<label>Department / Laboratory<select name="department" disabled>${selectOptions([],'Select a college / domain first')}</select></label>`)}<div class="ome-filter-actions"><button class="btn" type="submit">Apply filters</button><button class="btn btn-outline" id="pub-dashboard-clear" type="button">Clear filters</button></div></form>
      <div id="pub-dashboard-context"></div><div id="pub-dashboard-content"></div>`;
    const form=root.querySelector('#pub-dashboard-filter'),college=form.elements.college,department=form.elements.department,content=root.querySelector('#pub-dashboard-content');
    const updateDepartments=()=>{const names=uniqueOptions(eligible.filter(r=>normalized(canonicalCollege(r.college))===normalized(college.value)).map(r=>canonicalDepartment(r.college,r.department)));department.innerHTML=selectOptions(names,college.value?'All departments / laboratories':'Select a college / domain first');department.disabled=!college.value;};
    college.addEventListener('change',updateDepartments);
    form.addEventListener('submit',event=>{event.preventDefault();applied={year:form.elements.year.value,college:college.value,department:department.value};facultyPage=1;render();});
    root.querySelector('#pub-dashboard-clear').onclick=()=>{form.reset();updateDepartments();applied={year:'',college:'',department:''};facultySearch='';facultySort='count';facultyPage=1;render();};
    function render(){
      O.writeFilters(applied);
      const rows=eligible.filter(r=>(!applied.year||publicationYear(r.publication_date)===applied.year)&&(!applied.college||normalized(canonicalCollege(r.college))===normalized(applied.college))&&(!applied.department||normalized(canonicalDepartment(r.college,r.department))===normalized(applied.department)));
      const distinct=new Set(rows.map(publicationKey)),authors=facultyRankings(rows),departmentList=rankings(rows),collegeMap=new Map();
      rows.forEach(r=>{const name=canonicalCollege(r.college);if(!name)return;const key=normalized(name);if(!collegeMap.has(key))collegeMap.set(key,{name,titles:new Set()});collegeMap.get(key).titles.add(publicationKey(r));});
      const collegeList=[...collegeMap.values()].sort((a,b)=>b.titles.size-a.titles.size||a.name.localeCompare(b.name));
      const departmentMap=new Map();rows.forEach(r=>{const name=canonicalDepartment(r.college,r.department);if(!name)return;const key=normalized(name);if(!departmentMap.has(key))departmentMap.set(key,{label:name,titles:new Set()});departmentMap.get(key).titles.add(publicationKey(r));});
      const chartLevel=applied.department?'author':applied.college?'department':'college';
      const chartGroups=chartLevel==='college'?collegeList.map(c=>({label:c.name,count:c.titles.size})):chartLevel==='department'?[...departmentMap.values()].map(d=>({label:d.label,count:d.titles.size})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label)):authors.map(a=>({label:a.name,count:a.titles.size}));
      const chartMax=Math.max(1,...chartGroups.map(item=>item.count));
      const chartLabel=chartLevel==='college'?'College / Domain':chartLevel==='department'?'Department / Laboratory':'Author';
      const breadcrumb=`<nav class="pub-chart-breadcrumb" aria-label="Publication chart breakdown" tabindex="-1"><button type="button" data-chart-back="college" ${chartLevel==='college'?'aria-current="page" disabled':''}>All colleges / domains</button>${applied.college?`<span aria-hidden="true">›</span><button type="button" data-chart-back="department" ${chartLevel==='department'?'aria-current="page" disabled':''}>${esc(applied.college)}</button>`:''}${applied.department?`<span aria-hidden="true">›</span><span aria-current="page">${esc(applied.department)}</span>`:''}</nav>`;
      const yearChart=chartGroups.length?`${breadcrumb}<div class="pub-comparison-heading"><span>${chartLabel}</span><span>Distinct publications</span></div><ul class="pub-comparison-chart" aria-label="Publications by ${chartLabel.toLowerCase()}">${chartGroups.map((item,index)=>`<li data-legend-index="${index}" ${index>=6?'hidden':''}><div class="pub-comparison-row"><span class="pub-comparison-name">${esc(item.label)}</span><span class="pub-comparison-track" aria-hidden="true"><span style="width:${item.count/chartMax*100}%;background:${publicationCollegeColor(chartLevel==='college'?item.label:applied.college)}"></span></span><strong>${item.count}</strong></div></li>`).join('')}</ul>${chartGroups.length>6?`<button class="pub-legend-more" type="button" aria-expanded="false">Show all ${chartGroups.length}</button>`:''}<p class="pub-chart-method">Bars start at zero. A publication can be counted in more than one group; records without a ${chartLevel==='college'?'college / domain':chartLevel==='department'?'department / laboratory':'author'} are not included in this breakdown.</p>`:`${breadcrumb}<p class="muted">No ${chartLabel.toLowerCase()} data matches these filters.</p>`;
      const recordsLink='#/publications?'+new URLSearchParams({scope:'dashboard',year:applied.year,college:applied.college,department:applied.department}).toString();
      root.querySelector('#pub-dashboard-context').innerHTML = OMEUI.context(`${distinct.size} publication${distinct.size === 1 ? '' : 's'}`, [applied.year || 'All years', applied.college || 'All colleges / domains', applied.department]);
      const faculty=authors.filter(a=>a.name.toLocaleLowerCase().includes(facultySearch.toLocaleLowerCase())).sort((a,b)=>facultySort==='name'?a.name.localeCompare(b.name):b.titles.size-a.titles.size||a.name.localeCompare(b.name));
      const pages=Math.max(1,Math.ceil(faculty.length/10));facultyPage=Math.min(facultyPage,pages);const offset=(facultyPage-1)*10,visible=faculty.slice(offset,offset+10);
      content.innerHTML=`<div class="pub-dashboard-stats" aria-label="Publication summary"><div><span>Distinct Publications</span><strong>${distinct.size}</strong></div><div><span>Contributing Authors</span><strong>${authors.length}</strong></div><div><span>Colleges / Domains</span><strong>${collegeList.length}</strong></div><div><span>Departments / Laboratories</span><strong>${departmentList.length}</strong></div></div>
        <p class="pub-dashboard-note">Counts use matching MSU–General Santos author records. A publication is counted once per title, date and venue, and may count for more than one department. Records without one identifiable year are included only in All years totals. Author names do not independently confirm faculty status.</p>
        <section class="card pub-dashboard-panel"><div class="pub-dashboard-heading"><div><h3>Publications by ${chartLabel}</h3><p>${chartLevel==='author'?'Distinct publications per author.':chartLevel==='department'?'Distinct publications per department / laboratory.':'Distinct publications per college / domain.'}</p></div><a href="${esc(recordsLink)}">View matching publication records →</a></div>${yearChart}</section>
        <section class="card pub-dashboard-panel"><div class="pub-dashboard-heading"><div><h3>Department / Laboratory Performance</h3><p>Top ${Math.min(10,departmentList.length)} departments by distinct publications</p></div><a href="#/publication-rankings">View department rankings →</a></div>${departmentList.length?`<div class="pub-dashboard-table-wrap pub-dashboard-departments table-wrap" role="region" aria-label="Department publication performance" tabindex="0"><table><thead><tr><th scope="col">College / Domain</th><th scope="col">Department / Laboratory</th><th scope="col">Publications</th><th scope="col">Rank</th></tr></thead><tbody>${departmentList.slice(0,10).map(d=>`<tr><td>${esc(d.college)}</td><th scope="row"><a href="${esc(rankingLink(d,applied.year))}">${esc(d.department)}</a></th><td>${d.titles.size}</td><td>${d.rank}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No eligible department records match these filters.</p>'}</section>
        <section class="card pub-dashboard-panel"><div class="pub-dashboard-heading"><div><h3>Faculty / Author Performance</h3><p>Based on author names and recorded MSU–General Santos affiliations.</p></div><a href="#/faculty-rankings">View faculty rankings →</a></div><form class="pub-dashboard-faculty-controls" id="pub-dashboard-faculty-form" role="search"><label>Search authors<input name="author" type="search" value="${esc(facultySearch)}" placeholder="Author name"></label><label>Sort by<select name="sort"><option value="count" ${facultySort==='count'?'selected':''}>Most publications</option><option value="name" ${facultySort==='name'?'selected':''}>Author name</option></select></label><button class="btn" type="submit">Apply</button></form><p class="muted small" role="status">Showing ${faculty.length?offset+1:0}–${Math.min(offset+10,faculty.length)} of ${faculty.length} matching authors</p>${faculty.length?`<div class="pub-dashboard-table-wrap pub-dashboard-authors table-wrap" role="region" aria-label="Faculty publication performance" tabindex="0"><table><thead><tr><th scope="col">Author</th><th scope="col">College / Domain</th><th scope="col">Department / Laboratory</th><th scope="col">Publications</th></tr></thead><tbody>${visible.map(a=>`<tr><th scope="row">${esc(a.name)}</th><td>${a.colleges.size?[...a.colleges].map(esc).join('<br>'):'—'}</td><td>${a.departments.size?[...a.departments].map(esc).join('<br>'):'—'}</td><td>${a.titles.size}</td></tr>`).join('')}</tbody></table></div><nav class="pub-pagination" aria-label="Author results pages"><button class="btn btn-outline" type="button" data-dashboard-page="prev" aria-label="Previous page" ${facultyPage===1?'disabled':''}>&lt;</button><span>Page ${facultyPage} of ${pages}</span><button class="btn btn-outline" type="button" data-dashboard-page="next" aria-label="Next page" ${facultyPage===pages?'disabled':''}>&gt;</button></nav>`:'<p class="muted">No authors match the search.</p>'}</section>`;
      content.querySelector('#pub-dashboard-faculty-form').onsubmit=e=>{e.preventDefault();facultySearch=e.currentTarget.elements.author.value.trim();facultySort=e.currentTarget.elements.sort.value;facultyPage=1;render();content.querySelector('[name=author]')?.focus({preventScroll:true});};
      content.querySelectorAll('[data-chart-back]').forEach(button=>button.onclick=()=>{form.elements.year.value=applied.year;if(button.dataset.chartBack==='college'){college.value='';updateDepartments();applied.college='';applied.department='';}else{college.value=applied.college;updateDepartments();applied.department='';}facultyPage=1;facultySearch='';render();});
      const more=content.querySelector('.pub-legend-more');if(more)more.onclick=()=>{const expanded=more.getAttribute('aria-expanded')!=='true';content.querySelectorAll('[data-legend-index]').forEach((item,index)=>{if(index>=6)item.hidden=!expanded;});more.setAttribute('aria-expanded',String(expanded));more.textContent=expanded?'Show less':`Show all ${chartGroups.length}`;};
      content.querySelectorAll('[data-dashboard-page]').forEach(button=>button.onclick=()=>{facultyPage+=button.dataset.dashboardPage==='next'?1:-1;render();content.querySelector('#pub-dashboard-faculty-form')?.scrollIntoView({block:'nearest'});});
    }
    const linked = O.readFilters({ year: '', college: '', department: '' });
    form.elements.year.value = years.includes(linked.year) ? linked.year : '';
    college.value = colleges.includes(linked.college) ? linked.college : '';
    updateDepartments();
    department.value = [...department.options].some(option => option.value === linked.department) ? linked.department : '';
    applied = { year: form.elements.year.value, college: college.value, department: department.value };
    if (applied.department) form.querySelector('.ome-more-filters').open = true;
    render();
  }
  function drawUnpublished(root) {
    const canEdit = data.canEdit;
    root.innerHTML=header('Unpublished Publications',canEdit?'Review and restore publications previously moved from the active list.':'Browse publications previously moved from the active list.',O.Store.user?.role==='viewer'?'<a class="btn" href="#/publications">View publications</a>':'<a class="btn" href="#/publications-manage">Manage data</a>') + '<section class="card pub-unpublished"><p class="muted">These publications are excluded from active lists and rankings.</p><form id="pub-archive-search" role="search" class="pub-search-row"><label class="pub-archive-search-label">Search unpublished publications<input type="search" name="query" placeholder="Search title, author, DOI or EID"></label><button class="btn" type="submit">Search</button><button class="btn btn-outline" type="button" id="pub-archive-clear">Clear</button></form><p id="pub-archive-count" class="muted small" role="status"></p><div id="pub-unpublished-list"></div></section>';
    const holder=root.querySelector('#pub-unpublished-list'), search=root.querySelector('#pub-archive-search'), count=root.querySelector('#pub-archive-count'); let query='';
    const groups=()=>publicationGroups(data.unpublished || []);
    function render() {
      const all=groups(), matches=all.filter(group=>!query || group.some(row=>fields.some(([key])=>normalized(row[key]).includes(query)) || normalized(row.unpublished_reason).includes(query)));
      count.textContent=`Showing ${matches.length} of ${all.length} unpublished publications.`;
      holder.innerHTML=matches.length ? matches.map(group=>{const r=group[0];return `<article class="pub-unpublished-item"><div><strong>${esc(r.publication_title)}</strong><p>${esc(r.publication_date || 'Date unavailable')} · ${esc(r.publication_venue || 'Source unavailable')}</p><p>${r.doi?'DOI: '+esc(r.doi):'DOI unavailable'} · ${r.scopus_eid?'EID: '+esc(r.scopus_eid):'EID unavailable'}</p>${r.unpublished_reason?`<p>Reason: ${esc(r.unpublished_reason)}</p>`:''}<details><summary>View Authors and Affiliations (${group.length})</summary><ul>${group.map(a=>`<li>${esc(a.author_name || 'Unknown author')} — ${esc([a.school,a.college,a.department].filter(Boolean).join(' · ') || 'Affiliation not provided')}</li>`).join('')}</ul></details></div>${canEdit?`<div class="pub-archive-actions"><button class="btn btn-outline" type="button" data-restore="${Number(r.id)}">Restore publication</button><button class="btn btn-outline pub-archive-delete" type="button" data-delete-archived="${Number(r.id)}">Delete permanently</button></div>`:''}</article>`;}).join(''):'<p class="muted">No unpublished publications found.</p>';
    }
    search.addEventListener('submit',event=>{event.preventDefault();query=normalized(search.elements.query.value);render();});
    root.querySelector('#pub-archive-clear').addEventListener('click',()=>{search.elements.query.value='';query='';render();});
    if (canEdit) holder.addEventListener('click',async event=>{
      const remove=event.target.closest('[data-delete-archived]'), restore=event.target.closest('[data-restore]');
      if(remove){const group=groups().find(g=>Number(g[0].id)===Number(remove.dataset.deleteArchived));if(!group)return;remove.disabled=true;try{if(!await deletePublication(group,'unpublished')){remove.disabled=false;return;}}catch(error){alert(error.message);remove.disabled=false;return;}try{data=await request('data');render();count.textContent+=' · Publication permanently deleted.';}catch(error){alert('The publication was deleted, but the list could not be refreshed. Reload the page.');}return;}
      if(!restore)return;const group=groups().find(g=>Number(g[0].id)===Number(restore.dataset.restore));if(!group||!await omeConfirm({title:'Restore Publication?',message:'Restore this publication and all of its authors to the active publication lists and rankings?',action:'Restore publication'}))return;restore.disabled=true;try{await request('set-publication-status',{ids:group.map(r=>Number(r.id)),expected_status:'unpublished',status:'active',reason:''});data=await request('data');render();count.textContent+=' · Publication restored.';}catch(error){alert(error.message);restore.disabled=false;}
    });
    render();
  }
  async function open(root, page) {
    const route = {dashboard:'#/publications-dashboard', publications: '#/publications', manage:'#/publications-manage', unpublished:'#/publications-unpublished', department: '#/publication-rankings', faculty: '#/faculty-rankings'}[page];
    const current = ++token; root.innerHTML = '<div class="card" role="status">Loading publication records…</div>';
    try { data = await request(page==='unpublished'?'data&scope=archive':'data'); if (current !== token || !root.isConnected || location.hash.split('?')[0] !== route) return; useOrganizationDirectory(data.directory); if(page==='dashboard')drawDashboard(root);else if(page==='unpublished')drawUnpublished(root);else if (page === 'faculty') drawFacultyRankings(root); else if (page === 'department') drawRankings(root); else drawList(root,page==='manage'); }
    catch (error) { if (current !== token || location.hash.split('?')[0] !== route) return; root.innerHTML = `${header('Publications Unavailable', 'The records could not be loaded.')}<div class="card pub-empty"><p role="alert">${esc(error.message)}</p><button class="btn" id="pub-retry">Try again</button></div>`; root.querySelector('#pub-retry').onclick = () => open(root, page); }
  }
  O.views.publications = root => open(root, 'publications');
  O.views['publications-dashboard'] = root => open(root, 'dashboard');
  O.views['publications-manage'] = root => open(root, 'manage');
  O.views['publications-unpublished'] = root => open(root, 'unpublished');
  O.views['publication-rankings'] = root => open(root, 'department');
  O.views['faculty-rankings'] = root => open(root, 'faculty');
})();
