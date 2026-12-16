/* Financial Performance › Manage Data: add or correct a fiscal year's figures (administrators only). */
(function () {
  'use strict';
  const O = window.OME;
  const esc = O.esc;
  const F = O.finance;
  const state = { search: '', notice: '', error: false };
  let visit = 0, sequence = 0;
  O.addChartCleanup(() => { visit++; });

  const peso = v => '₱' + Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const millions = v => '₱' + (Number(v || 0) / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + 'M';
  const share = (a, b) => b ? (a / b * 100).toFixed(1) + '%' : '—';
  const value = v => v === null || v === undefined ? '' : v;
  const FIELDS = [['approp', 'Appropriation'], ['allot', 'Allotment'], ['oblig', 'Obligation'], ['disb', 'Disbursement'],
    ['unreleased', 'Unreleased appropriation'], ['unobligated', 'Unobligated allotment'], ['unpaid', 'Unpaid obligation']];
  const CATEGORIES = ['General Administration and Support', 'Support to Operations', 'Operations', 'Project(s)'];
  const builtIn = year => Boolean(F.builtIn(year));

  async function send(action, body) {
    const response = await fetch('finance_api.php?action=' + action, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data;
    try { data = await response.json(); } catch (_) { throw new Error('The server did not confirm whether the change was saved. Check the data before retrying.'); }
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    return data;
  }

  function render(root) {
    const data = [...F.data()].reverse();
    const list = data.filter(d => `FY ${d.year} ${d.content.driver}`.toLowerCase().includes(state.search.trim().toLowerCase()));
    const saved = F.state.saved;
    const lineCount = data.reduce((n, d) => n + d.content.lines.length, 0);
    const problem = F.state.error ? `Saved figures could not be read (${F.state.error}). The built-in figures are shown; editing is turned off.`
      : !F.state.installed ? 'Before you can save, import db/finance_data.sql once in phpMyAdmin.' : '';
    const canSave = F.state.installed && !F.state.error;
    root.innerHTML = `<div class="section-head lic-page-head"><div><span class="lic-head-eyebrow">Office of Monitoring and Evaluation · Financial Performance</span><h2>Manage Financial Data</h2><p class="muted">Maintain fiscal years, GAA line items and budget execution figures.</p></div><div class="lic-head-action"><button class="btn" id="fin-add" type="button" ${canSave ? '' : 'disabled'}>Add fiscal year</button><button class="btn ghost" id="fin-backup" type="button">Export backup</button><a class="btn ghost" href="#/change-history?module=finance">Change history</a></div></div>
      ${F.subnav('finance-manage')}
      ${problem ? `<p class="lic-feedback is-error" role="alert">${esc(problem)}</p>` : ''}
      ${state.notice ? `<p class="lic-feedback${state.error ? ' is-error' : ''}" role="${state.error ? 'alert' : 'status'}">${esc(state.notice)}</p>` : ''}
      <section class="lic-manage-overview" aria-label="Financial records overview">
        <div class="lic-manage-stat"><span class="lic-stat-label">Fiscal years</span><strong>${data.length}</strong><span class="lic-stat-note">FY ${data[data.length - 1].year}–${data[0].year}</span></div>
        <div class="lic-manage-stat"><span class="lic-stat-label">GAA line items</span><strong>${lineCount}</strong><span class="lic-stat-note">Across all years</span></div>
        <div class="lic-manage-stat"><span class="lic-stat-label">Edited years</span><strong>${Object.keys(saved).length}</strong><span class="lic-stat-note">Changed or added here</span></div></section>
      <section class="card lic-panel lic-directory-panel"><div class="lic-filter-heading"><div><span class="lic-eyebrow">Fiscal year directory</span><h3>Find a Fiscal Year</h3><p class="muted small">Search by year or main budget driver, then open its records below.</p></div></div><div class="lic-panel-head lic-directory-tools"><label class="lic-search">Search fiscal years<input type="search" id="fin-search" placeholder="Example: 2026 or ICT" value="${esc(state.search)}" autocomplete="off"></label><span class="lic-count-pill" role="status">${list.length} of ${data.length} years</span></div></section>
      <section class="lic-list-section" aria-labelledby="fin-list-title"><div class="lic-list-heading"><div><span class="lic-eyebrow">Budget records</span><h3 id="fin-list-title">Fiscal Years</h3></div><p class="muted small">View a year's figures or edit them.</p></div>
      <div class="lic-program-grid">${list.length ? list.map(d => {
        const changed = Boolean(saved[d.year]);
        const tag = !changed ? 'Report figures' : builtIn(d.year) ? 'Edited' : 'Added';
        return `<article class="lic-program-card"><div class="lic-program-card-top"><span class="lic-program-type">Fiscal year${d.content.asOf ? ` · as of ${esc(d.content.asOf)}` : ''}</span><span class="lic-status ${changed ? 'is-active' : 'is-inactive'}">${tag}</span></div>
          <h4>FY ${d.year}</h4><div class="lic-program-exam"><span class="lic-detail-label">Appropriation · released</span><p>${millions(d.approp)} · ${share(d.allot, d.approp)}</p><span class="lic-detail-label">Main driver</span><p>${esc(d.content.driver || 'Not recorded')}</p></div>
          <div class="lic-program-card-bottom"><span class="lic-period-count"><strong>${d.content.lines.length}</strong> line items</span><div class="lic-card-actions"><button class="btn fin-view" type="button" data-year="${d.year}">View figures</button><button class="btn ghost fin-edit" type="button" data-year="${d.year}" ${canSave ? '' : 'disabled'}>Edit</button>${changed ? `<button class="btn danger fin-remove" type="button" data-year="${d.year}">${builtIn(d.year) ? 'Restore original' : 'Delete'}</button>` : ''}</div></div></article>`;
      }).join('') : '<p class="lic-empty-state">No fiscal year matches this search.</p>'}</div></section>`;

    root.querySelector('#fin-search').oninput = event => {
      state.search = event.target.value;
      const at = event.target.selectionStart;
      render(root);
      const box = root.querySelector('#fin-search');
      box.focus();
      box.setSelectionRange(at, at);
    };
    root.querySelector('#fin-add').onclick = () => editor(root, null);
    root.querySelector('#fin-backup').onclick = async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try { await exportExcel(); }
      catch (error) { notify(error.message || 'Could not create the Excel file. Please try again.', true); render(root); return; }
      button.disabled = false;
    };
    root.querySelectorAll('.fin-view').forEach(button => button.onclick = () => viewer(Number(button.dataset.year)));
    root.querySelectorAll('.fin-edit').forEach(button => button.onclick = () => editor(root, Number(button.dataset.year)));
    root.querySelectorAll('.fin-remove').forEach(button => button.onclick = () => remove(root, Number(button.dataset.year)));
  }

  const loadScript = src => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL(src, document.baseURI).href;
    script.onload = resolve;
    script.onerror = () => { script.remove(); reject(new Error('The Excel export files could not be loaded. Check the uploaded website files.')); };
    document.head.append(script);
  });

  async function exportExcel() {
    if (!window.JSZip) await loadScript('vendor/jszip/jszip.min.js');
    if (!window.FinanceExcel) await loadScript('js/finance-excel.js?v=1');
    const data = F.data();
    const summary = data.map(d => [d.year, d.content.asOf, d.gaa.ps, d.gaa.mooe, d.gaa.co, d.gaa.ps + d.gaa.mooe + d.gaa.co,
      d.approp, d.allot, d.approp ? d.allot / d.approp * 100 : null, d.oblig, d.disb, d.unreleased, d.unobligated, d.unpaid, d.content.driver]);
    const lines = data.flatMap(d => d.content.lines.map(([category, item, ps, mooe, co]) => [d.year, category, item, ps, mooe, co, ps + mooe + co]));
    const execution = data.flatMap(d => d.rows.map(row => [d.year, row.cls, ...FIELDS.map(([key]) => row[key])]));
    const scope = `FY ${data[0].year}–${data[data.length - 1].year} · Amounts in Philippine pesos · Exported ${new Date().toISOString().slice(0, 10)}`;
    const blob = await window.FinanceExcel.create({ scope, summary, lines, execution });
    const link = document.createElement('a'), url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `ome-financial-performance-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.append(link);
    link.click();
    setTimeout(() => { link.remove(); URL.revokeObjectURL(url); }, 60000);
  }

  function notify(message, error = false) { state.notice = message; state.error = error; }

  async function remove(root, year) {
    const original = builtIn(year);
    const agreed = await window.omeConfirm({
      title: original ? `Restore FY ${year}?` : `Delete FY ${year}?`,
      message: original ? `Your changes to FY ${year} will be removed and the figures from the report will show again. This cannot be undone.` : `FY ${year} and all its line items will be removed. This cannot be undone.`,
      action: original ? 'Restore original' : 'Delete year', destructive: true
    });
    if (!agreed) return;
    try { await send('delete-year', { year }); await F.load(); notify(original ? `FY ${year} restored to the report figures.` : `FY ${year} deleted.`); }
    catch (error) { notify(error.message, true); }
    render(root);
  }

  function table(headers, rows, caption) {
    return `<div class="lic-table-wrap" role="region" aria-label="${esc(caption)}" tabindex="0"><table class="lic-table"><caption class="sr-only">${esc(caption)}</caption><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function dialog(title, body, saveLabel) {
    const box = document.createElement('dialog');
    const id = `fin-dialog-${++sequence}`;
    const back = document.activeElement;
    box.className = 'lic-dialog lic-dialog-wide fin-dialog';
    box.setAttribute('aria-labelledby', id);
    box.innerHTML = `<form class="lic-modal-form" data-editor-form><header><h2 id="${id}">${esc(title)}</h2><button type="button" class="lic-close" aria-label="Close dialog">×</button></header><div class="lic-modal-body">${body}<p class="lic-form-error" role="alert" tabindex="-1" hidden></p></div><footer><button type="button" class="btn subtle lic-cancel">${saveLabel ? 'Cancel' : 'Close'}</button>${saveLabel ? `<button type="submit" class="btn lic-save">${esc(saveLabel)}</button>` : ''}</footer></form>`;
    document.body.append(box);
    box.querySelector('.lic-close').onclick = box.querySelector('.lic-cancel').onclick = () => box.close();
    box.addEventListener('close', () => { box.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); });
    box.showModal();
    return box;
  }

  function viewer(year) {
    const d = F.data().find(item => item.year === year);
    dialog(`FY ${year} Figures`, `<p class="muted">${esc(d.content.driver)}</p>
      <h3>GAA Line Items</h3>${table(['Budget Category', 'Line Item / Program', 'PS', 'MOOE', 'CO'], d.content.lines.map(([cat, item, ps, mooe, co]) => `<tr><td>${esc(cat)}</td><th scope="row">${esc(item)}</th><td class="lic-rate">${peso(ps)}</td><td class="lic-rate">${peso(mooe)}</td><td class="lic-rate">${peso(co)}</td></tr>`).join('') + `<tr><td></td><th scope="row">Total</th><td class="lic-rate">${peso(d.gaa.ps)}</td><td class="lic-rate">${peso(d.gaa.mooe)}</td><td class="lic-rate">${peso(d.gaa.co)}</td></tr>`, `FY ${year} line items`)}
      <h3>Budget Execution</h3>${table(['Class', ...FIELDS.map(f => f[1])], d.rows.map(row => `<tr><th scope="row">${row.cls}</th>${FIELDS.map(([key]) => `<td class="lic-rate">${peso(row[key])}</td>`).join('')}</tr>`).join(''), `FY ${year} budget execution`)}`);
  }

  const amount = (name, current, label, extra = '') => `<input type="number" step="0.01" name="${name}" value="${value(current)}" aria-label="${esc(label)}" ${extra}>`;
  function lineRow(line = ['Operations', '', '', '', '']) {
    const [category, item, ps, mooe, co] = line;
    return `<tr class="fin-line"><td><input name="category" list="fin-categories" maxlength="120" required value="${esc(category)}" aria-label="Budget category"></td><td><textarea name="item" maxlength="400" rows="3" required aria-label="Line item or program">${esc(item)}</textarea></td><td>${amount('ps', ps || '', 'PS amount', 'min="0"')}</td><td>${amount('mooe', mooe || '', 'MOOE amount', 'min="0"')}</td><td>${amount('co', co || '', 'CO amount', 'min="0"')}</td><td><button type="button" class="btn danger fin-drop" aria-label="Remove line item">Remove</button></td></tr>`;
  }

  function editor(root, year) {
    const current = year === null ? null : F.data().find(item => item.year === year);
    const latest = F.data()[F.data().length - 1];
    // A new year starts with last year's line item names and no amounts.
    const content = current ? current.content : {
      asOf: '', driver: '', source: '', balanceNote: '', recordingNote: '', totals: {},
      lines: latest.content.lines.map(([category, item]) => [category, item, '', '', '']),
      execution: { PS: {}, MOOE: {}, CO: {} }
    };
    const totals = content.totals || {};
    const box = dialog(current ? `Edit FY ${year}` : 'Add Fiscal Year', `<p class="muted small">Amounts are in Philippine pesos. A blank amount in the line items counts as zero.</p>
      <div class="lic-form-grid">
        <label>Fiscal year<input type="number" name="year" min="2000" max="2100" required value="${current ? year : latest.year + 1}" ${current ? 'readonly' : ''}></label>
        <label>Figures as of (leave blank for a full year)<input name="asOf" maxlength="30" placeholder="Example: July 2026" value="${esc(content.asOf)}"></label>
        <label class="lic-wide">Main driver of the budget<input name="driver" maxlength="300" value="${esc(content.driver)}"></label>
        <label class="lic-wide">Source of the line items<textarea name="source" maxlength="600" rows="2">${esc(content.source)}</textarea></label>
      </div>
      <h3>GAA Line Items</h3><p class="muted small">The yearly PS, MOOE and CO totals are added up from these rows, unless you enter a corrected total below them.</p>
      <datalist id="fin-categories">${CATEGORIES.map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <div class="lic-table-wrap"><table class="lic-table fin-edit-table"><thead><tr><th>Budget Category</th><th>Line Item / Program</th><th>PS</th><th>MOOE</th><th>CO</th><th><span class="sr-only">Remove</span></th></tr></thead><tbody id="fin-lines">${content.lines.map(lineRow).join('')}</tbody></table></div>
      <div class="lic-modal-toolbar"><button type="button" class="btn ghost" id="fin-add-line">Add line item</button><strong id="fin-line-total" role="status"></strong></div>
      <div class="lic-form-grid">
        ${[['ps', 'PS'], ['mooe', 'MOOE'], ['co', 'CO']].map(([key, label]) => `<label>Corrected GAA total, ${label}<input type="number" step="0.01" name="total.${key}" placeholder="Sum of line items" value="${value(totals[key])}"></label>`).join('')}
      </div>
      <h3>Budget Execution (Budget Management Office)</h3><p class="muted small">Leave the last three rows blank to have them calculated. Type a value only when the record shows a different one.</p>
      <div class="lic-table-wrap"><table class="lic-table fin-edit-table"><thead><tr><th>Figure</th>${F.CLASSES.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>
        ${FIELDS.map(([key, label]) => `<tr><th scope="row">${label}</th>${F.CLASSES.map(cls => `<td>${amount(`${cls}.${key}`, content.execution[cls]?.[key], `${cls} ${label}`, F.BASE_FIELDS.includes(key) ? 'min="0" required' : 'placeholder="Calculated"')}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <h3>Notes and Corrections</h3><p class="muted small">Optional. Leave a total blank to use the sum of PS, MOOE and CO.</p>
      <div class="lic-form-grid">
        <label>Corrected total appropriation<input type="number" step="0.01" name="total.approp" placeholder="Calculated" value="${value(totals.approp)}"></label>
        <label>Corrected total allotment<input type="number" step="0.01" name="total.allot" placeholder="Calculated" value="${value(totals.allot)}"></label>
        <label>Corrected total unreleased<input type="number" step="0.01" name="total.unreleased" placeholder="Calculated" value="${value(totals.unreleased)}"></label>
        <label class="lic-wide">Largest component of the outstanding balances<input name="balanceNote" maxlength="200" value="${esc(content.balanceNote)}"></label>
        <label class="lic-wide">Recording note (shown under the execution report)<textarea name="recordingNote" maxlength="500" rows="2">${esc(content.recordingNote)}</textarea></label>
      </div>`, current ? 'Save changes' : 'Add fiscal year');

    const form = box.querySelector('form');
    const lines = box.querySelector('#fin-lines');
    const number = input => input.value.trim() === '' ? null : Number(input.value);
    const readLines = () => [...lines.querySelectorAll('.fin-line')].map(row => {
      const get = name => row.querySelector(`[name="${name}"]`);
      return [get('category').value.trim(), get('item').value.trim(), number(get('ps')) || 0, number(get('mooe')) || 0, number(get('co')) || 0];
    });
    const totalLine = () => {
      const all = readLines();
      const sum = i => all.reduce((n, line) => n + line[i], 0);
      box.querySelector('#fin-line-total').textContent = `PS ${peso(sum(2))} · MOOE ${peso(sum(3))} · CO ${peso(sum(4))}`;
    };
    lines.addEventListener('input', totalLine);
    lines.addEventListener('click', event => {
      const drop = event.target.closest('.fin-drop');
      if (!drop) return;
      drop.closest('tr').remove();
      totalLine();
      box.querySelector('#fin-add-line').focus();
    });
    box.querySelector('#fin-add-line').onclick = () => { lines.insertAdjacentHTML('beforeend', lineRow()); lines.lastElementChild.querySelector('[name=item]').focus(); totalLine(); };
    totalLine();

    form.onsubmit = async event => {
      event.preventDefault();
      const message = box.querySelector('.lic-form-error');
      const button = box.querySelector('.lic-save');
      const field = name => form.querySelector(`[name="${name}"]`);
      message.hidden = true;
      button.disabled = true;
      try {
        const chosen = Number(field('year').value);
        if (!current && F.years().includes(chosen)) throw new Error(`FY ${chosen} is already listed. Use Edit on that year instead.`);
        const entered = readLines();
        if (!entered.length) throw new Error('Add at least one line item.');
        const execution = Object.fromEntries(F.CLASSES.map(cls => [cls, Object.fromEntries(FIELDS.map(([key]) => [key, number(field(`${cls}.${key}`))]))]));
        const next = {
          asOf: field('asOf').value.trim(), driver: field('driver').value.trim(), source: field('source').value.trim(),
          balanceNote: field('balanceNote').value.trim(), recordingNote: field('recordingNote').value.trim(),
          lines: entered, execution,
          totals: { ps: number(field('total.ps')), mooe: number(field('total.mooe')), co: number(field('total.co')), approp: number(field('total.approp')), allot: number(field('total.allot')), unreleased: number(field('total.unreleased')) }
        };
        const figures = F.compute(chosen, next);
        const review = `GAA appropriation: ${millions(figures.gaa.ps + figures.gaa.mooe + figures.gaa.co)}\nReleased: ${millions(figures.allot)} of ${millions(figures.approp)} (${share(figures.allot, figures.approp)})\nObligated: ${millions(figures.oblig)}\nDisbursed: ${millions(figures.disb)}`;
        if (!await window.omeConfirm({ title: `Save FY ${chosen}?`, message: review, action: 'Save figures' })) return;
        await send('save-year', { year: chosen, content: next });
        await F.load();
        notify(current ? `FY ${chosen} updated.` : `FY ${chosen} added.`);
        box.close();
        render(root);
      } catch (error) {
        message.textContent = error.message;
        message.hidden = false;
        message.focus();
      } finally { button.disabled = false; }
    };
  }

  O.views['finance-manage'] = async root => {
    const mine = ++visit;
    notify('');
    root.innerHTML = '<div class="card" role="status">Loading financial data…</div>';
    await F.load();
    if (mine !== visit) return;
    if (!F.state.canEdit && !F.state.error) { location.replace('#/finance'); return; }
    render(root);
  };
})();
