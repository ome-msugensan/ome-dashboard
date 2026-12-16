/* University KPI Monitoring: independent dashboard and administrator workspace. */
(function () {
  'use strict';
  const O = window.OME;
  const esc = O.esc;
  const state = { data: null, direction: '', year: null, office: '', search: '', notice: '', error: false, openIndicatorIds: new Set() };
  let loadToken = 0;
  const fields = ['indicator_name', 'baseline_2025', 'baseline_note', 'remarks'];

  async function request(action, body) {
    const response = await fetch('kpi_api.php?action=' + encodeURIComponent(action), {
      method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `KPI request failed (${response.status})`);
    return result;
  }
  function availableYears() {
    return [...new Set([2026, 2027, 2028, 2029, 2030, ...state.data.years.map(row => Number(row.report_year))])]
      .filter(year => Number.isInteger(year) && year >= 2026 && year <= 2100).sort((a, b) => a - b);
  }
  async function refresh() {
    state.data = await request('data');
    state.data.years = Array.isArray(state.data.years) ? state.data.years : [];
    const years = availableYears();
    if (!years.includes(Number(state.year))) {
      const current = new Date().getFullYear();
      state.year = years.filter(year => year <= current).pop() || years[0];
    }
    return state.data;
  }
  function yearly(item, year = state.year) {
    return state.data.years.find(row => Number(row.indicator_id) === Number(item.indicator_id) && Number(row.report_year) === Number(year));
  }
  function text(value) { return value == null || String(value).trim() === '' ? '<span class="kpi-dash">—</span>' : esc(value).replace(/\n/g, '<br>'); }
  function head(title, subtitle, action = '') {
    return `<div class="section-head kpi-page-head"><div><span class="kpi-head-eyebrow">Office of Monitoring and Evaluation · University KPI Monitoring</span><h2>${title}</h2><p class="muted">${subtitle}</p></div>${action ? `<div class="kpi-head-action">${action}</div>` : ''}</div>`;
  }
  function notice() { return state.notice ? `<p class="kpi-notice${state.error ? ' is-error' : ''}" role="${state.error ? 'alert' : 'status'}">${esc(state.notice)}</p>` : ''; }
  function setNotice(message, error = false) { state.notice = message; state.error = error; }
  function directionOptions(allLabel = 'All strategic directions') {
    return `<option value="">${allLabel}</option>` + state.data.directions.map(direction =>
      `<option value="${Number(direction.direction_id)}" ${state.direction === String(direction.direction_id) ? 'selected' : ''}>Direction ${Number(direction.direction_number)} · ${esc(direction.title)}</option>`).join('');
  }
  function sourceOffices(item) {
    return Array.isArray(item?.source_offices) ? item.source_offices : item?.source_office ? [item.source_office] : [];
  }
  function officeDisplayName(name) {
    const marker = ' — ';
    const separator = name.lastIndexOf(marker);
    if (separator < 0) return name;
    const domain = name.slice(separator + marker.length).trim();
    const domains = state.data.office_domains || [];
    return domains.some(value => value.toLocaleLowerCase() === domain.toLocaleLowerCase())
      ? name.slice(0, separator).trim() : name;
  }
  function assignedOffices() {
    return [...new Set(state.data.indicators.flatMap(sourceOffices))].sort((a, b) => a.localeCompare(b));
  }
  function officeFilter() {
    const offices = assignedOffices();
    // Keep the selected office available even if its last KPI is reassigned.
    if (state.office && state.office !== ':missing' && !offices.includes(state.office)) offices.push(state.office);
    const options = offices.map(name =>
      `<option value="${esc(name)}" ${name === state.office ? 'selected' : ''}>${esc(name)}</option>`);
    return `<label>Data Source Office<select id="kpi-office-filter">
      <option value="">All offices</option>
      <option value=":missing" ${state.office === ':missing' ? 'selected' : ''}>Unassigned KPIs</option>
      ${options.join('')}</select></label>`;
  }
  function officeLabel(item) {
    const offices = sourceOffices(item);
    return `<div class="kpi-office"><span>Data Source</span>${offices.length
      ? `<ul class="kpi-office-names">${offices.map(name => `<li>${esc(officeDisplayName(name))}</li>`).join('')}</ul>`
      : '<span class="kpi-office-unassigned">Unassigned</span>'}</div>`;
  }
  function filtered() {
    const query = state.search.toLocaleLowerCase();
    const directions = state.data.directions.filter(direction => !state.direction || String(direction.direction_id) === state.direction);
    return directions.map(direction => ({ direction, indicators: state.data.indicators.filter(indicator =>
      String(indicator.direction_id) === String(direction.direction_id) &&
      (!state.office || (state.office === ':missing' ? !sourceOffices(indicator).length : sourceOffices(indicator).includes(state.office))) &&
      (!query || `${indicator.indicator_name} ${sourceOffices(indicator).join(' ')} ${indicator.remarks} ${direction.title}`.toLocaleLowerCase().includes(query)))
    })).filter(group => group.indicators.length);
  }
  function summary() {
    const updates = state.data.years.filter(record => {
      const actual = record.actual_value?.trim();
      return actual && !/^(no actual data|not yet available)$/i.test(actual);
    }).length;
    return `<div class="kpi-summary" aria-label="KPI overview">
      <div class="kpi-summary-item"><span>Strategic Directions</span><strong>${state.data.directions.length}</strong></div>
      <div class="kpi-summary-item"><span>KPIs Monitored</span><strong>${state.data.indicators.length}</strong></div>
      <div class="kpi-summary-item"><span>Yearly Actuals Recorded</span><strong>${updates}</strong></div>
    </div>`;
  }
  function valueCell(label, value, extra = '') {
    return `<td data-label="${esc(label)}"><span class="kpi-mobile-label">${esc(label)}</span><span class="kpi-cell-value">${text(value)}${extra}</span></td>`;
  }
  function yearCell(item, year) {
    const record = yearly(item, year);
    const actual = record?.actual_value?.trim();
    const unavailable = /^(no actual data|not yet available)$/i.test(actual || '');
    return `<td data-label="${year}"><span class="kpi-mobile-label">${year}</span><span class="kpi-cell-value">
      <span class="kpi-year-target"><span>Target</span><strong>${text(record?.target_value)}</strong></span>
      ${actual ? `<span class="kpi-year-actual${unavailable ? ' is-unavailable' : ''}"><span>Actual${record.actual_as_of ? ` · ${esc(record.actual_as_of)}` : ''}</span><strong>${text(actual)}</strong></span>` : ''}
      ${record?.year_note ? `<span class="kpi-year-note">${text(record.year_note)}</span>` : ''}
    </span></td>`;
  }
  function indicatorRow(item) {
    return `<tr><th scope="row" data-label="KPI">${esc(item.indicator_name)}${officeLabel(item)}</th>
      ${valueCell('Baseline 2025', item.baseline_2025, item.baseline_note ? `<span class="kpi-cell-note">${text(item.baseline_note)}</span>` : '')}
      ${availableYears().map(year => yearCell(item, year)).join('')}
      ${valueCell('Standing remarks', item.remarks)}</tr>`;
  }
  function directionTable(group) {
    const { direction, indicators } = group;
    const years = availableYears();
    const minWidth = 480 + years.length * 145;
    return `<section class="kpi-direction" aria-labelledby="kpi-direction-${Number(direction.direction_id)}">
      <header class="kpi-direction-head"><div><span class="kpi-eyebrow">Strategic Direction ${Number(direction.direction_number)}</span><h3 id="kpi-direction-${Number(direction.direction_id)}">${esc(direction.title)}</h3></div><span class="kpi-direction-count">${indicators.length} KPI${indicators.length === 1 ? '' : 's'}</span></header>
      <div class="kpi-table-scroll" role="region" tabindex="0" aria-label="Strategic Direction ${Number(direction.direction_number)} KPI table">
        <p class="kpi-scroll-hint" aria-hidden="true">Scroll sideways to view each year’s target and actual accomplishment.</p>
        <table class="kpi-table" style="--kpi-min-width:${minWidth}px"><caption class="sr-only">${esc(direction.title)} KPIs, baseline 2025 and yearly targets and actuals</caption>
          <colgroup><col style="width:19%"><col style="width:12%">${years.map(() => `<col style="width:${(48 / years.length).toFixed(2)}%">`).join('')}<col style="width:21%"></colgroup>
          <thead><tr><th scope="col">KPI</th><th scope="col">Baseline 2025</th>${years.map(year => `<th scope="col">${year}</th>`).join('')}<th scope="col">Remarks</th></tr></thead>
          <tbody>${indicators.map(indicatorRow).join('')}</tbody></table>
      </div></section>`;
  }
  function renderDashboard(root) {
    O.writeFilters({ direction: state.direction, office: state.office, search: state.search });
    const groups = filtered();
    const shown = groups.reduce((sum, group) => sum + group.indicators.length, 0);
    root.innerHTML = `${head('University KPI Monitoring', 'Compare the 2025 baseline with each year’s target and actual accomplishment.', state.data.canEdit ? '<a class="btn" href="#/kpi-manage">Manage Data</a>' : '')}
      <section class="ome-filter-panel" aria-label="KPI filters"><div><span class="kpi-eyebrow">Explore the scorecard</span><h3>Find an Indicator</h3><p class="muted small">Find KPIs by their data source office, strategic direction, or indicator name.</p></div>
        <div class="ome-filter-fields"><label>Strategic Direction<select id="kpi-direction-filter">${directionOptions()}</select></label>
          ${officeFilter()}
          <label>Search KPI, Office or Remarks<input id="kpi-search" type="search" value="${esc(state.search)}" placeholder="Search Indicators" autocomplete="off"></label></div>
        ${OMEUI.context(`Showing ${shown} of ${state.data.indicators.length} KPIs`, [state.data.directions.find(direction => String(direction.direction_id) === state.direction)?.title || 'All strategic directions', state.search ? `Search “${state.search.trim()}”` : ''])}</section>
      ${summary()}
      <div class="kpi-directions">${groups.length ? groups.map(directionTable).join('') : '<div class="card kpi-empty">No KPIs match those filters. Try another direction or search term.</div>'}</div>
      <p class="kpi-source-note">Source: supplied OME University KPI monitoring tables and subsequent annual updates. Each actual appears in its own reporting-year column.</p>`;
    bindFilters(root, renderDashboard);
  }
  function manageGroup(group) {
    const { direction, indicators } = group;
    const canEdit = state.data.canEdit;
    return `<section class="kpi-manage-group" aria-labelledby="kpi-manage-${Number(direction.direction_id)}"><header><div><span class="kpi-eyebrow">Strategic Direction ${Number(direction.direction_number)}</span><h3 id="kpi-manage-${Number(direction.direction_id)}">${esc(direction.title)}</h3><span class="kpi-direction-count">${indicators.length} KPI${indicators.length === 1 ? '' : 's'}</span></div>${canEdit ? `<button class="btn ghost kpi-edit-direction" type="button" data-id="${Number(direction.direction_id)}">Edit Direction</button>` : ''}</header>
      <div class="kpi-manage-items">${indicators.map(item => {
        return `<details class="kpi-manage-item" data-indicator-id="${Number(item.indicator_id)}" ${state.openIndicatorIds.has(Number(item.indicator_id)) ? 'open' : ''}><summary><strong>${esc(item.indicator_name)}</strong><span>${canEdit ? 'View and edit annual values' : 'View annual values'}</span></summary>
          <div class="kpi-manage-item-body">${officeLabel(item)}${canEdit ? '<p class="kpi-manage-help">Use Edit KPI Details to assign data source offices. Edit a year to update its target or accomplishment.</p>' : ''}<div class="kpi-manage-year-list"${canEdit ? '' : ' data-read-only'}><div class="kpi-manage-year-heading" aria-hidden="true"><span>Year</span><span>Target</span><span>Actual accomplishment</span>${canEdit ? '<span></span>' : ''}</div>${availableYears().map(year => {
            const record = yearly(item, year);
            return `<div class="kpi-manage-year-row"><strong class="kpi-manage-year">${year}</strong><div class="kpi-manage-value"><span class="kpi-manage-mobile-label">Target</span>${text(record?.target_value)}</div><div class="kpi-manage-value"><span class="kpi-manage-mobile-label">Actual accomplishment</span>${text(record?.actual_value)}${record?.actual_as_of ? `<small>As of ${esc(record.actual_as_of)}</small>` : ''}</div>${canEdit ? `<button class="btn ghost kpi-edit-year" type="button" data-id="${Number(item.indicator_id)}" data-year="${year}" aria-label="Edit ${year} target and actual for ${esc(item.indicator_name)}">Edit ${year}</button>` : ''}</div>`;
          }).join('')}</div>${canEdit ? `<div class="kpi-manage-actions"><button class="btn ghost kpi-edit-indicator" type="button" data-id="${Number(item.indicator_id)}" aria-label="Edit details for ${esc(item.indicator_name)}">Edit KPI details</button><button class="btn ghost kpi-add-year" type="button" data-id="${Number(item.indicator_id)}" aria-label="Add another year for ${esc(item.indicator_name)}">Add another year</button></div>` : ''}</div></details>`;
      }).join('')}</div></section>`;
  }
  function renderManage(root, keepView = false) {
    O.writeFilters({ direction: state.direction, office: state.office, search: state.search });
    for (const details of root.querySelectorAll('.kpi-manage-item')) {
      const id = Number(details.dataset.indicatorId);
      if (details.open) state.openIndicatorIds.add(id);
      else state.openIndicatorIds.delete(id);
    }
    const canEdit = state.data.canEdit;
    const groups = filtered();
    const shown = groups.reduce((sum, group) => sum + group.indicators.length, 0);
    const content = `${head('Manage University KPI Data', canEdit ? 'Maintain KPI details and record each year’s target, actual, reporting date, and evidence.' : 'Read-only access to KPI targets and accomplishments.', canEdit ? '<button class="btn" id="kpi-add" type="button">Add KPI</button>' : '')}${notice()}
      <section class="ome-filter-panel" aria-label="Find a KPI record"><div><span class="kpi-eyebrow">Data management</span><h3>Find a KPI Record</h3><p class="muted small">${canEdit ? 'Open a KPI to edit a target and actual within its year. Add another year when the plan extends.' : 'Open a KPI to see its reported annual targets and actuals.'}</p></div>
        <div class="ome-filter-fields"><label>Strategic direction<select id="kpi-direction-filter">${directionOptions()}</select></label>
          ${officeFilter()}
          <label>Search KPI, Office or Remarks<input id="kpi-search" type="search" value="${esc(state.search)}" placeholder="Search Indicators" autocomplete="off"></label></div>
        ${OMEUI.context(`Showing ${shown} of ${state.data.indicators.length} KPIs`, [state.data.directions.find(direction => String(direction.direction_id) === state.direction)?.title || 'All strategic directions', state.search ? `Search “${state.search.trim()}”` : ''])}</section>
      ${summary()}
      <div class="kpi-manage-groups">${groups.length ? groups.map(manageGroup).join('') : '<div class="card kpi-empty">No KPI records match those filters.</div>'}</div>`;
    if (keepView) {
      const updated = document.createElement('template');
      updated.innerHTML = content;
      for (const selector of ['.kpi-manage-groups', '.kpi-summary', '.ome-filter-context']) {
        root.querySelector(selector)?.replaceWith(updated.content.querySelector(selector));
      }
      for (const id of ['kpi-direction-filter', 'kpi-office-filter']) {
        root.querySelector('#' + id).innerHTML = updated.content.querySelector('#' + id).innerHTML;
      }
      const message = updated.content.querySelector('.kpi-notice');
      const previous = root.querySelector('.kpi-notice');
      if (previous) previous.replaceWith(message);
      else if (message) root.querySelector('.kpi-page-head').after(message);
    } else {
      root.innerHTML = content;
      bindFilters(root, renderManage);
    }
    if (!canEdit) return;
    root.querySelector('#kpi-add').onclick = () => indicatorDialog(root);
    root.querySelectorAll('.kpi-edit-indicator').forEach(button => button.onclick = () =>
      indicatorDialog(root, state.data.indicators.find(item => Number(item.indicator_id) === Number(button.dataset.id))));
    root.querySelectorAll('.kpi-edit-year').forEach(button => button.onclick = () =>
      yearDialog(root, state.data.indicators.find(item => Number(item.indicator_id) === Number(button.dataset.id)), Number(button.dataset.year)));
    root.querySelectorAll('.kpi-add-year').forEach(button => button.onclick = () =>
      yearDialog(root, state.data.indicators.find(item => Number(item.indicator_id) === Number(button.dataset.id)), Math.max(...availableYears()) + 1));
    root.querySelectorAll('.kpi-edit-direction').forEach(button => button.onclick = () =>
      directionDialog(root, state.data.directions.find(item => Number(item.direction_id) === Number(button.dataset.id))));
  }
  function bindFilters(root, render) {
    root.querySelector('#kpi-office-filter').onchange = event => {
      state.office = event.target.value;
      render(root);
      root.querySelector('#kpi-office-filter').focus({ preventScroll: true });
    };
    root.querySelector('#kpi-direction-filter').onchange = event => {
      state.direction = event.target.value; render(root); root.querySelector('#kpi-direction-filter').focus({ preventScroll: true });
    };
    root.querySelector('#kpi-search').oninput = event => {
      state.search = event.target.value;
      const start = event.target.selectionStart, end = event.target.selectionEnd;
      render(root);
      const search = root.querySelector('#kpi-search');
      search.focus({ preventScroll: true }); search.setSelectionRange(start, end);
    };
  }
  function openDialog(title, body, onSave, options = {}) {
    const returnFocus = document.activeElement;
    const returnScroll = { left: window.scrollX, top: window.scrollY, behavior: 'instant' };
    const dialog = document.createElement('dialog');
    dialog.className = 'kpi-dialog' + (options.compact ? ' kpi-dialog-compact' : '');
    dialog.setAttribute('aria-labelledby', 'kpi-dialog-title');
    dialog.setAttribute('aria-modal', 'true');
    dialog.innerHTML = `<form class="kpi-dialog-form" data-editor-form>
      <header><div><h2 id="kpi-dialog-title" tabindex="-1">${esc(title)}</h2>
        <p class="kpi-dialog-description">${esc(options.description || '')}</p></div>
        <button type="button" class="kpi-dialog-close" aria-label="Close dialog">×</button></header>
      <div class="kpi-dialog-body">${body}<p class="kpi-dialog-error" role="alert" tabindex="-1" hidden></p></div>
      <footer><button type="button" class="btn subtle kpi-dialog-cancel">Cancel</button>
        <button type="submit" class="btn kpi-dialog-save">Save Changes</button></footer></form>`;
    document.body.append(dialog);
    const form = dialog.querySelector('form');
    const save = dialog.querySelector('.kpi-dialog-save');
    let saving = false;
    const close = () => { if (!saving) dialog.close(); };
    dialog.querySelector('.kpi-dialog-close').onclick = close;
    dialog.querySelector('.kpi-dialog-cancel').onclick = close;
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...form.querySelectorAll('button, input, select, textarea')]
        .filter(control => !control.disabled && control.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement.id === 'kpi-dialog-title')) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      else {
        const replacement = [...document.querySelectorAll('.kpi-manage-item button, .kpi-edit-direction')].find(button =>
          button.className === returnFocus?.className && button.dataset.id === returnFocus?.dataset.id && button.dataset.year === returnFocus?.dataset.year);
        (replacement || document.querySelector('.kpi-manage-item[open] summary') || document.querySelector('#kpi-add'))?.focus({ preventScroll: true });
      }
      window.scrollTo(returnScroll);
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (saving) return;
      const error = dialog.querySelector('.kpi-dialog-error');
      // Read and validate form values before disabling the controls.
      const pendingSave = onSave(form);
      saving = true;
      form.setAttribute('aria-busy', 'true');
      const controls = [...form.querySelectorAll('button, input, select, textarea')].filter(control => !control.disabled);
      controls.forEach(control => { control.disabled = true; });
      dialog.querySelector('#kpi-dialog-title').focus({ preventScroll: true });
      save.textContent = 'Saving…';
      error.hidden = true;
      error.textContent = '';
      try { await pendingSave; dialog.close(); }
      catch (cause) {
        error.textContent = cause.message || 'Could not save this KPI. Please try again.';
        error.hidden = false;
        controls.forEach(control => { control.disabled = false; });
        save.textContent = 'Save Changes';
        form.removeAttribute('aria-busy');
        saving = false;
        error.focus();
      }
    });
    dialog.showModal();
    dialog.querySelector('#kpi-dialog-title').focus({ preventScroll: true });
    return dialog;
  }

  function indicatorDialog(root, item) {
    const currentDirection = item?.direction_id || state.direction || state.data.directions[0]?.direction_id;
    let selectedOffices = [...sourceOffices(item)];
    const choices = [...new Set([...assignedOffices(), ...(state.data.offices || [])])].sort((a, b) => a.localeCompare(b));
    const body = `<section class="kpi-editor-section" aria-labelledby="kpi-identity-heading">
        <h3 id="kpi-identity-heading">KPI Details</h3>
        <div class="kpi-form-grid">
          <label class="kpi-field-wide">Strategic Direction <span class="kpi-required">(required)</span>
            <select name="direction_id" required>${state.data.directions.map(direction => `<option value="${Number(direction.direction_id)}" ${String(direction.direction_id) === String(currentDirection) ? 'selected' : ''}>Direction ${Number(direction.direction_number)} · ${esc(direction.title)}</option>`).join('')}</select></label>
          <label class="kpi-field-wide">KPI Name <span class="kpi-required">(required)</span>
            <input name="indicator_name" type="text" maxlength="255" required value="${esc(item?.indicator_name || '')}"></label>
          <fieldset class="kpi-offices-editor kpi-field-wide">
            <legend>Data Source Offices</legend>
            <p id="kpi-office-help" class="kpi-field-hint">Select or type an office, then choose Add Office. Assign all offices that supply data for this KPI across reporting years.</p>
            <label class="sr-only" for="kpi-office-entry">Office name</label>
            <div class="kpi-office-entry-row">
              <input id="kpi-office-entry" type="text" maxlength="600" list="kpi-offices" autocomplete="off" aria-describedby="kpi-office-help">
              <button type="button" class="btn subtle kpi-office-add">Add Office</button>
            </div>
            <ul class="kpi-selected-offices" aria-label="Assigned data source offices"></ul>
            <p class="kpi-offices-empty kpi-field-hint">No offices assigned.</p>
            <div class="sr-only" role="status" id="kpi-office-status"></div>
          </fieldset>
          <datalist id="kpi-offices">${choices.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
        </div>
      </section>
      <section class="kpi-editor-section" aria-labelledby="kpi-baseline-heading">
        <h3 id="kpi-baseline-heading">2025 Baseline</h3>
        <div class="kpi-form-grid">
          <label>Baseline Value<input name="baseline_2025" type="text" maxlength="1000" value="${esc(item?.baseline_2025 || '')}"></label>
          <label>Display Order<input name="sort_order" type="number" min="0" step="1" required value="${Number(item?.sort_order || 0)}"></label>
          <label class="kpi-field-wide">Baseline Explanation<textarea name="baseline_note" maxlength="3000" rows="3">${esc(item?.baseline_note || '')}</textarea></label>
        </div>
      </section>
      <section class="kpi-editor-section" aria-labelledby="kpi-evidence-heading">
        <h3 id="kpi-evidence-heading">Remarks and Verification</h3>
        <label>Standing Remarks and Means of Verification<textarea name="remarks" maxlength="5000" rows="4">${esc(item?.remarks || '')}</textarea></label>
      </section>`;
    const dialog = openDialog(item ? 'Edit KPI' : 'Add KPI', body, async form => {
      const values = { indicator_id: Number(item?.indicator_id || 0), direction_id: Number(form.elements.direction_id.value), sort_order: Number(form.elements.sort_order.value) };
      fields.forEach(field => { values[field] = form.elements[field].value.trim(); });
      if (!values.indicator_name) throw new Error('Enter a KPI name.');
      // Include a typed office when the administrator saves directly from the input.
      if (dialog.querySelector('#kpi-office-entry').value.trim()) addOffice(false);
      values.source_offices = [...selectedOffices];
      const saved = await request('save-indicator', values);
      await refresh();
      const id = Number(item?.indicator_id || saved.indicator_id);
      state.openIndicatorIds.add(id);
      const visible = filtered().some(group => group.indicators.some(row => Number(row.indicator_id) === id));
      const message = item ? 'KPI details and data source offices updated.' : 'KPI added.';
      setNotice(message + (visible ? '' : ' The saved KPI no longer matches your current filters.'));
      renderManage(root, true);
    }, { description: 'Assign data source offices and maintain the indicator’s baseline and verification details.' });
    const entry = dialog.querySelector('#kpi-office-entry');
    const list = dialog.querySelector('.kpi-selected-offices');
    const status = dialog.querySelector('#kpi-office-status');

    function renderOffices() {
      list.innerHTML = selectedOffices.map((name, index) => `<li><span>${esc(name)}</span>
        <button type="button" data-office-index="${index}" aria-label="Remove ${esc(name)}">×</button></li>`).join('');
      dialog.querySelector('.kpi-offices-empty').hidden = selectedOffices.length > 0;
    }
    function addOffice(focus = true) {
      const name = entry.value.trim().replace(/\s+/g, ' ');
      if (!name) { status.textContent = 'Enter an office name to add.'; entry.focus(); return; }
      const duplicate = selectedOffices.some(office => office.toLowerCase() === name.toLowerCase());
      if (!duplicate) selectedOffices.push(name);
      status.textContent = duplicate ? `${name} is already assigned.` : `${name} added.`;
      entry.value = '';
      renderOffices();
      if (focus) entry.focus();
    }
    dialog.querySelector('.kpi-office-add').onclick = () => addOffice();
    entry.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); addOffice(); }
    });
    list.addEventListener('click', event => {
      const button = event.target.closest('button[data-office-index]');
      if (!button) return;
      const index = Number(button.dataset.officeIndex);
      const removed = selectedOffices.splice(index, 1)[0];
      renderOffices();
      status.textContent = `${removed} removed.`;
      (list.querySelectorAll('button')[index] || entry).focus();
    });
    renderOffices();
  }

  function yearDialog(root, item, selectedYear = state.year) {
    const record = yearly(item, selectedYear);
    const body = `<div class="kpi-editor-context"><strong>${esc(item.indicator_name)}</strong>${officeLabel(item)}</div>
      <section class="kpi-editor-section" aria-labelledby="kpi-reporting-heading">
        <h3 id="kpi-reporting-heading">Reporting Period</h3>
        <label>Reporting Year <span class="kpi-required">(required)</span><input name="report_year" type="number" min="2026" max="2100" step="1" required value="${Number(selectedYear)}" aria-describedby="kpi-year-help">
          <small id="kpi-year-help" class="kpi-field-hint">Changing the year loads its saved target, accomplishment, and evidence.</small></label>
      </section>
      <section class="kpi-editor-section" aria-labelledby="kpi-results-heading">
        <h3 id="kpi-results-heading">Target and Accomplishment</h3>
        <div class="kpi-form-grid">
          <label>Annual Target<input name="target_value" type="text" maxlength="500" value="${esc(record?.target_value || '')}"></label>
          <label>Actual Accomplishment<input name="actual_value" type="text" maxlength="1000" value="${esc(record?.actual_value || '')}" aria-describedby="kpi-actual-help">
            <small id="kpi-actual-help" class="kpi-field-hint">Leave blank if the result is still unknown.</small></label>
          <label class="kpi-field-wide">Actual As-of Date or Period<input name="actual_as_of" type="text" maxlength="150" value="${esc(record?.actual_as_of || '')}" aria-describedby="kpi-period-help">
            <small id="kpi-period-help" class="kpi-field-hint">For example, August 2027 or First Quarter 2027.</small></label>
        </div>
      </section>
      <section class="kpi-editor-section" aria-labelledby="kpi-year-evidence-heading">
        <h3 id="kpi-year-evidence-heading">Supporting Information</h3>
        <label>Year-specific Remarks or Evidence<textarea name="year_note" maxlength="5000" rows="4">${esc(record?.year_note || '')}</textarea></label>
      </section>`;
    const dialog = openDialog(`Update ${Number(selectedYear)}`, body, async form => {
      const year = Number(form.elements.report_year.value);
      if (!Number.isInteger(year) || year < 2026 || year > 2100) throw new Error('Enter a reporting year from 2026 to 2100.');
      await request('save-year', {
        indicator_id: Number(item.indicator_id), report_year: year,
        target_value: form.elements.target_value.value.trim(), actual_value: form.elements.actual_value.value.trim(),
        actual_as_of: form.elements.actual_as_of.value.trim(), year_note: form.elements.year_note.value.trim()
      });
      state.year = year;
      await refresh();
      state.openIndicatorIds.add(Number(item.indicator_id));
      setNotice(`${year} KPI record saved.`);
      renderManage(root, true);
    }, { description: 'Record this year’s target, actual accomplishment, and supporting evidence.' });
    dialog.querySelector('[name="report_year"]').addEventListener('change', event => {
      const year = Number(event.target.value);
      if (!Number.isInteger(year) || year < 2026 || year > 2100) return;
      const saved = yearly(item, year);
      for (const field of ['target_value', 'actual_value', 'actual_as_of', 'year_note']) dialog.querySelector('form').elements[field].value = saved?.[field] || '';
      dialog.querySelector('#kpi-dialog-title').textContent = `Update ${year}`;
    });
  }

  function directionDialog(root, item) {
    openDialog(`Edit Strategic Direction ${Number(item.direction_number)}`,
      `<section class="kpi-editor-section"><label>Strategic Direction Title <span class="kpi-required">(required)</span>
        <textarea name="title" maxlength="255" rows="3" required>${esc(item.title)}</textarea></label></section>`,
      async form => {
        const title = form.elements.title.value.trim();
        if (!title) throw new Error('Enter a strategic direction title.');
        await request('save-direction', { direction_id: Number(item.direction_id), title });
        await refresh();
        setNotice('Strategic direction updated.');
        renderManage(root, true);
      }, { compact: true, description: 'Update the title shown on the dashboard and in Manage Data.' });
  }

  function errorPage(root, error) {
    root.innerHTML = `${head('University KPI Data Unavailable', 'The survey and licensure sections remain available.')}<div class="card kpi-error-page"><p role="alert">${esc(error.message)}</p><button class="btn" type="button" id="kpi-retry">Try again</button></div>`;
    root.querySelector('#kpi-retry').onclick = () => load(root, location.hash.split('?')[0] === '#/kpi-manage' ? renderManage : renderDashboard);
  }
  async function load(root, render) {
    const token = ++loadToken;
    const expectedRoute = render === renderManage ? 'kpi-manage' : 'kpi';
    root.innerHTML = '<div class="card" role="status">Loading University KPI data…</div>';
    try {
      await refresh();
      if (token !== loadToken || root !== document.getElementById('view') || location.hash.split('?')[0] !== '#/' + expectedRoute) return;
      const linked = O.readFilters({ direction: state.direction, office: state.office, search: state.search });
      state.direction = state.data.directions.some(direction => String(direction.direction_id) === linked.direction) ? linked.direction : '';
      state.office = linked.office;
      state.search = linked.search;
      render(root);
    } catch (error) { if (token === loadToken && location.hash.split('?')[0] === '#/' + expectedRoute) errorPage(root, error); }
  }
  O.views.kpi = root => load(root, renderDashboard);
  O.views['kpi-manage'] = root => load(root, renderManage);
})();
