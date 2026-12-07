/* Survey response management for signed-in OME personnel. */
(function () {
  'use strict';
  const O = window.OME;
  const { Store, SQD, summarize, groupBy, periodsOf, periodKey, periodLabel, importForms, fmt, esc } = O;
  let tab = 'import';
  let pending = null; // parsed import awaiting confirmation

  const displayDate = value => /^\d{4}-\d{2}-\d{2}/.test(value || '') ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value.slice(0, 10) + 'T00:00:00Z')) : value || '';

  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.append(t); setTimeout(() => t.remove(), 2600);
  }

  function authed() { return Store.authenticated; }

  function render(el) {
    if (!authed()) {
      el.innerHTML = `<div class="section-head"><div><h2>Survey Response Management</h2><p class="muted">Read-only access to survey dataset information.</p></div></div>
        ${datasetSummary(false)}<p><a href="#/reports">View survey reports and summarized findings</a></p>`;
      return;
    }
    el.innerHTML = `
      <div class="section-head"><div><h2>Survey Response Management</h2><p class="muted">For authorized OME personnel only.</p></div></div>
      <div class="subtabs">${[['import', 'Import Survey Results'], ['respondents', 'Respondent Details'], ['validate', 'Validate Response Counts'], ['categories', 'Manage Reporting Categories'], ['findings', 'Upload Summarized Findings']]
        .map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'active' : ''}">${l}</button>`).join('')}</div>
      <div id="pane"></div>`;
    el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(el); });
    const pane = el.querySelector('#pane');
    ({ import: importPane, respondents: target => respondentsPane(target), validate: validatePane, categories: categoriesPane, findings: findingsPane })[tab](pane, () => render(el));
  }

  async function respondentsPane(pane, offset = 0) {
    pane.innerHTML = '<div class="card"><h3>Respondent Details</h3><p class="small muted">Loading details…</p></div>';
    try {
      const { respondents, total } = await Store.respondentDetails(offset);
      if (!pane.isConnected) return;
      pane.innerHTML = `<div class="card"><h3>Respondent Details</h3>
        <p class="small muted">Only signed-in OME personnel can view these details. Historical imported responses have no saved personal details.</p>
        <p class="small" role="status">${total ? `Showing ${offset + 1}–${offset + respondents.length} of ${total}` : '0'} site submissions with saved details</p>
        ${total ? `<div class="btn-row"><button class="btn subtle" id="exportRespondents">Export respondent details (CSV)</button></div>
        <div class="table-wrap"><table><thead><tr><th>Reference</th><th>Date</th><th>Legal Name</th><th>Contact</th><th>Email</th><th>Office</th><th>Unit</th><th>Service</th><th>Staff</th></tr></thead><tbody>
          ${respondents.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(displayDate(r.date))}</td><td>${esc(r.legalName)}</td><td>${esc(r.contact)}</td><td>${esc(r.email)}</td><td>${esc(r.office)}</td><td>${esc(r.unit)}</td><td>${esc(r.service)}</td><td>${esc(r.staff)}</td></tr>`).join('')}
        </tbody></table></div><div class="btn-row">
          <button class="btn subtle" type="button" data-prev ${offset ? '' : 'disabled'}>Previous</button>
          <button class="btn subtle" type="button" data-next ${offset + respondents.length < total ? '' : 'disabled'}>Next</button>
        </div>` : '<p class="muted">No new site submissions yet.</p>'}</div>`;
      const previous = pane.querySelector('[data-prev]');
      const next = pane.querySelector('[data-next]');
      if (previous) previous.onclick = () => respondentsPane(pane, Math.max(0, offset - 50));
      if (next) next.onclick = () => respondentsPane(pane, offset + 50);
      const exportButton = pane.querySelector('#exportRespondents');
      if (exportButton) exportButton.onclick = async () => {
        exportButton.disabled = true;
        try {
          const response = await fetch('/api.php?action=respondents', { cache: 'no-store' });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Could not export respondent details.');
        const columns = ['id', 'date', 'legalName', 'contact', 'email', 'office', 'unit', 'service', 'staff'];
        const safeCell = value => /^[=+\-@\t\r]/.test(String(value || '')) ? "'" + value : value;
        O.downloadText('respondent-details.csv', O.toCSV([
          ['Reference', 'Date', 'Legal name', 'Contact', 'Email', 'Office', 'Unit', 'Service', 'Staff'],
          ...data.respondents.map(r => columns.map(c => safeCell(r[c] || '')))
        ]));
        } catch (error) { toast(error.message); }
        finally { exportButton.disabled = false; }
      };
    } catch (error) {
      if (pane.isConnected) pane.innerHTML = `<div class="card"><h3>Respondent Details</h3><p class="error-text" role="alert">${esc(error.message)}</p><button class="btn ghost" type="button" data-retry>Try again</button></div>`;
      pane.querySelector('[data-retry]')?.addEventListener('click', () => respondentsPane(pane, offset));
    }
  }

  /* ---------- Import ---------- */
  function datasetSummary(showExport) {
    const meta = Store.importMeta();
    const counts = Store.surveyCounts();
    return `<div class="card"><h3>Current Dataset</h3>
        <table><tbody>
          <tr><td>Source</td><td>${esc(meta.source)}${meta.builtIn ? ' <span class="pill neutral">built-in</span>' : ''}</td></tr>
          <tr><td>${meta.builtIn ? 'Exported' : 'Imported'}</td><td>${esc(displayDate(meta.exported || meta.importedAt))}</td></tr>
          <tr><td>Responses from sheet</td><td>${fmt.num(counts.base)}</td></tr>
          <tr><td>Submitted on this site</td><td>${fmt.num(counts.submissions)}</td></tr>
        </tbody></table>
        ${showExport ? `<div class="btn-row" style="margin-top:14px">
          <button class="btn subtle" id="exportSubs" ${counts.submissions ? '' : 'disabled'}>Export site submissions (CSV)</button>
        </div>` : ''}</div>`;
  }

  function importPane(pane, rerender) {
    pane.innerHTML = `<div class="grid g2">
      <div class="card"><h3>Import Survey Results</h3>
        <p class="small">Upload the CSV from the Google Sheet (<i>File → Download → Comma-separated values</i>) or from Google Forms (<i>Responses → Download responses</i>).
        Names, contact numbers, e-mails and staff names are removed during import. Only the anonymized answers are kept.</p>
        <div class="dropzone" id="dz"><p><b>Drop the CSV file here</b> or</p><label class="btn ghost">Choose file<input type="file" accept=".csv,text/csv" id="file" hidden></label></div>
        <div id="preview" style="margin-top:14px"></div>
      </div>${datasetSummary(true)}</div>`;

    const dz = pane.querySelector('#dz'), file = pane.querySelector('#file');
    const read = f => { const r = new FileReader(); r.onload = () => preview(pane, f.name, r.result, rerender); r.readAsText(f); };
    file.onchange = () => file.files[0] && read(file.files[0]);
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag'); };
    dz.ondragleave = () => dz.classList.remove('drag');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag'); e.dataTransfer.files[0] && read(e.dataTransfer.files[0]); };
    pane.querySelector('#exportSubs').onclick = async event => {
      const button = event.currentTarget;
      const L = Store.lists;
      button.disabled = true;
      try {
        const submissions = await Store.siteSubmissions();
        const head = ['Reference', 'Date', 'Office', 'Unit', 'Service', 'Gender', 'Client type', 'CC1', 'CC2', 'CC3'].concat(SQD.map(q => q.code)).concat(['Comment']);
        const rows = submissions.map(s => [s.id, s.date, s.office, s.unit, s.service || '', s.gender, s.type, L.cc1[s.cc1] || '', L.cc2[s.cc2] || '', L.cc3[s.cc3] || ''].concat(s.sqd.map(v => v || 'N/A')).concat([s.comment]));
        O.downloadText('site-submissions.csv', O.toCSV([head].concat(rows)));
      } catch (error) { toast(error.message); }
      finally { button.disabled = false; }
    };
  }

  function preview(pane, name, text, rerender) {
    const res = importForms(text);
    pending = res;
    const box = pane.querySelector('#preview');
    if (res.issues.wrongColumns) {
      box.innerHTML = `<div class="callout">This file has ${res.header.length} columns. The Client Satisfaction Survey export has 42 (Timestamp … Comments). Check that you exported the right sheet.</div>`;
      return;
    }
    const dates = res.rows.map(r => r.date).sort();
    const i = res.issues;
    const warn = (n, label) => n ? `<li><span class="pill warn">${n}</span> ${label}</li>` : '';
    box.innerHTML = `<h4>${esc(name)}</h4>
      <table><tbody>
        <tr><td>Rows in file</td><td class="num">${fmt.num(res.total)}</td></tr>
        <tr><td>Valid responses</td><td class="num"><b>${fmt.num(res.rows.length)}</b></td></tr>
        <tr><td>Date range</td><td class="num">${dates[0] || '–'} to ${dates[dates.length - 1] || '–'}</td></tr>
      </tbody></table>
      <ul class="issue-list small" style="margin-top:10px">${warn(i.duplicates, 'duplicate submissions skipped (same timestamp, e-mail and office)') + warn(i.badDate, 'rows with an unreadable timestamp skipped') +
        warn(i.routed, 'responses with an extra sub-office answer from another section (form routing; ignored)') + warn(i.missingRatings, 'responses with one or more unanswered ratings (counted as N/A)') + warn(i.outOfRange, 'responses with a rating outside 1–5 (counted as N/A)') +
        (i.unknownOffice.length ? `<li><span class="pill warn">${i.unknownOffice.length}</span> office name(s) not in the current list: ${i.unknownOffice.map(esc).join('; ')}</li>` : '') || '<li><span class="pill good">OK</span> No issues found</li>'}</ul>
      <div class="btn-row" style="margin-top:10px"><button class="btn" id="confirmImport" ${res.rows.length ? '' : 'disabled'}>Replace dataset with these ${fmt.num(res.rows.length)} responses</button></div>`;
    box.querySelector('#confirmImport').onclick = async () => {
      const button = box.querySelector('#confirmImport'); button.disabled = true;
      try {
        await Store.replaceImported(pending.rows, { source: name });
        toast('Import complete'); pending = null; rerender();
      } catch (error) { toast(error.message); button.disabled = false; }
    };
  }

  /* ---------- Validate ---------- */
  async function validatePane(pane) {
    pane.innerHTML = '<div class="card" role="status">Loading response counts…</div>';
    try {
      const rows = await Store.surveyValidation();
      if (pane.isConnected) drawValidation(pane, rows);
    } catch (error) {
      if (!pane.isConnected) return;
      pane.innerHTML = `<div class="card"><p role="alert">${esc(error.message)}</p><button class="btn ghost" type="button">Try again</button></div>`;
      pane.querySelector('button').onclick = () => validatePane(pane);
    }
  }

  function drawValidation(pane, rows) {
    const pt = Store.settings.periodType;
    const periods = periodsOf(rows, pt);
    const offices = [...new Set(rows.map(r => r.office))].sort();
    const served = Store.clientsServed();

    const incomplete = rows.filter(r => r.sqd.some(v => !v)).length;
    const routed = rows.filter(r => r.routed);
    const noUnit = rows.filter(r => !r.unit && (Store.hierarchy[r.originalOffice || r.office] || []).length);
    const noCC = rows.filter(r => r.cc1 < 0).length;

    pane.innerHTML = `
      <div class="grid g3">
        <div class="card kpi"><div class="label">Total responses</div><div class="value">${fmt.num(rows.length)}</div><div class="foot">${periods.length} ${pt}s · ${offices.length} offices</div></div>
        <div class="card kpi"><div class="label">With N/A or blank ratings</div><div class="value">${fmt.num(incomplete)}</div><div class="foot">Excluded item by item from scores</div></div>
        <div class="card kpi"><div class="label">Form routing issues</div><div class="value">${fmt.num(routed.length)}</div><div class="foot">Also answered another office's section</div></div>
      </div>
      ${routed.length ? `<div class="callout" style="margin-top:16px"><b>Check the Google Form's section routing.</b> ${routed.length} clients were shown a second office's sub-office question after answering their own
        (most from ${[...groupBy(routed, r => r.originalOffice || r.office)].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([k, v]) => `${esc(k)} (${v.length})`).join(', ')}).
        In the Google Form, these sub-office options continue to the next section instead of jumping to <i>Service Quality</i>: every option under the Institute of Islamic, Arabic, and International Studies and under the OVC for Research, Extension, and Innovation;
        Procurement Management Office, Accounting Office and Business Income Generating Office (OVC for Administration and Finance); and Civil Security Services (Office of the Chancellor).
        These responses are still counted under the domain office the client chose; the extra answer is ignored.</div>` : ''}
      ${noUnit.length ? `<p class="small muted">${noUnit.length} responses chose a domain office but no sub-office or department. They are reported as “office-level / not specified”.</p>` : ''}
      ${noCC ? `<p class="small muted">${noCC} responses have no CC1 answer.</p>` : ''}
      <div class="card" style="margin-top:16px"><h3>Responses by Office and ${pt.charAt(0).toUpperCase() + pt.slice(1)}</h3>
        <p class="small muted">Type the number of clients each office served in a period (from its logbook or transaction records) to compute the response rate. Leave blank if not tracked.</p>
        <div class="table-wrap"><table id="vt"><thead><tr><th>Office</th>${periods.map(p => `<th class="num">${periodLabel(p)}</th>`).join('')}<th class="num">Total</th></tr></thead><tbody>
        ${offices.map(o => {
          const rs = rows.filter(r => r.office === o);
          return `<tr><td>${esc(o)}</td>${periods.map(p => {
            const n = rs.filter(r => periodKey(r.date, pt) === p).length, key = o + '||' + p, sv = served[key];
            return `<td class="num"><b>${n || '·'}</b>${sv ? `<div class="small ${n / sv < .1 ? 'delta-down' : 'muted'}">${(n / sv * 100).toFixed(0)}% of ${sv}</div>` : ''}
              <input type="number" min="0" placeholder="served" data-k="${esc(key)}" value="${sv || ''}" style="width:78px;margin-top:3px;font-size:.78rem;padding:3px 6px" aria-label="Clients served by ${esc(o)} in ${periodLabel(p)}"></td>`;
          }).join('')}<td class="num"><b>${rs.length}</b></td></tr>`;
        }).join('')}
        <tr class="total"><td>Total</td>${periods.map(p => `<td class="num">${rows.filter(r => periodKey(r.date, pt) === p).length}</td>`).join('')}<td class="num">${rows.length}</td></tr>
        </tbody></table></div></div>`;
    pane.querySelectorAll('input[data-k]').forEach(i => i.onchange = async () => {
      try { await Store.setServed(i.dataset.k, +i.value || 0); if (pane.isConnected) drawValidation(pane, rows); toast('Saved'); }
      catch (error) { toast(error.message); }
    });
  }

  /* ---------- Categories ---------- */
  function categoriesPane(pane, rerender) {
    const s = Store.settings;
    const offices = [...Store.surveyOffices()].sort();
    pane.innerHTML = `<div class="grid g2">
      <div class="card"><h3>Reporting Periods and Targets</h3>
        <div class="field"><label for="pt">Reporting period</label><select id="pt"><option value="month">Monthly</option><option value="quarter">Quarterly</option><option value="year">Annual</option></select></div>
        <div class="field"><label for="tg">Target CSS score (%) — 80% equals a weighted mean of 4.00</label><input type="number" id="tg" min="0" max="100" value="${s.target}"></div>
        <div class="field"><label for="mr">Minimum responses before an office is ranked</label><input type="number" id="mr" min="1" value="${s.minResponses}"></div>
        <h4 style="margin-top:16px">Rating Scale</h4><p class="small muted">Lowest weighted mean (1.00–5.00) for each rating. The CSS score is the weighted mean ÷ 5 × 100, so 4.21 equals 84.2%.</p>
        <table><tbody>${s.bands.map((b, i) => `<tr><td><input type="text" data-bl="${i}" value="${esc(b.label)}"></td><td>≥ <input type="number" data-bm="${i}" value="${b.min}" step="0.01" min="1" max="5" style="width:80px"></td></tr>`).join('')}</tbody></table>
        <div class="btn-row" style="margin-top:14px"><button class="btn" id="saveSet">Save settings</button><button class="btn subtle" id="resetSet">Restore defaults</button></div>
      </div>
      <div class="card"><h3>Office Reporting Names</h3>
        <p class="small muted">Rename an office for reports, or merge two offices by giving them the same reporting name. The original responses stay unchanged.</p>
        <div class="table-wrap"><table><thead><tr><th>Office in Survey</th><th>Report As</th></tr></thead><tbody>
        ${offices.map((o, i) => `<tr><td class="small">${esc(o)}</td><td><input type="text" data-alias="${i}" value="${esc(s.aliases[o] || '')}" placeholder="(same)" style="width:100%"></td></tr>`).join('')}
        </tbody></table></div>
        <h4 style="margin-top:16px">Service Dimensions</h4>
        <table><tbody>${SQD.map(q => `<tr><td><b>${q.code}</b></td><td>${esc(q.dim)}</td><td class="small muted">${esc(q.short)}</td></tr>`).join('')}</tbody></table>
      </div></div>`;
    pane.querySelector('#pt').value = s.periodType;
    pane.querySelector('#saveSet').onclick = async () => {
      const aliases = {};
      pane.querySelectorAll('[data-alias]').forEach(i => { if (i.value.trim()) aliases[offices[+i.dataset.alias]] = i.value.trim(); });
      const bands = s.bands.map((b, i) => ({ label: pane.querySelector(`[data-bl="${i}"]`).value.trim() || b.label, min: +pane.querySelector(`[data-bm="${i}"]`).value || 0 })).sort((a, b) => b.min - a.min);
      try {
        await Store.saveSettings({ periodType: pane.querySelector('#pt').value, target: +pane.querySelector('#tg').value || 80, minResponses: +pane.querySelector('#mr').value || 1, bands, aliases });
        toast('Settings saved'); rerender();
      } catch (error) { toast(error.message); }
    };
    pane.querySelector('#resetSet').onclick = async () => {
      try { await Store.resetSettings(); toast('Defaults restored'); rerender(); }
      catch (error) { toast(error.message); }
    };
  }

  /* ---------- Findings ---------- */
  function findingsPane(pane, rerender) {
    const rows = Store.all();
    const pt = Store.settings.periodType;
    const periods = periodsOf(rows, pt);
    const offices = [...new Set(rows.map(r => r.office))].sort();
    const list = Store.findings();
    pane.innerHTML = `<div class="grid g2">
      <div class="card"><h3>Upload Summarized Findings</h3>
        <p class="small muted">Findings appear in section VII of the CSS report and the office-level summary for the matching office and period.</p>
        <form id="ff">
          <div class="field"><label class="req" for="ft">Title</label><input type="text" id="ft" style="width:100%" placeholder="e.g. Q3 CSS findings – Registrar"></div>
          <div class="grid g2"><div class="field"><label for="fo">Office</label><select id="fo" style="width:100%"><option value="">All offices</option>${offices.map(o => `<option>${esc(o)}</option>`).join('')}</select></div>
          <div class="field"><label for="fp">Period</label><select id="fp" style="width:100%"><option value="">All periods</option>${periods.map(p => `<option value="${p}">${periodLabel(p)}</option>`).join('')}</select></div></div>
          <div class="field"><label class="req" for="fs">Summary of findings</label><textarea id="fs"></textarea></div>
          <div class="field"><label for="fa">Recommendations / action plan</label><textarea id="fa"></textarea></div>
          <div class="field"><label for="ffile">Attachment (PDF, DOCX or XLSX, up to 1 MB)</label><input type="file" id="ffile" accept=".pdf,.doc,.docx,.xls,.xlsx"></div>
          <div class="error-text" id="fe"></div>
          <button class="btn" type="submit">Save findings</button>
        </form></div>
      <div class="card"><h3>Uploaded Findings</h3>
        ${list.length ? list.map(f => `<div class="quote"><b>${esc(f.title)}</b><div class="meta">${esc(f.office || 'All offices')} · ${f.period ? periodLabel(f.period) : 'All periods'} · added ${esc(f.added)}${f.fileName ? ' · 📎 ' + esc(f.fileName) : ''}</div>
          <p class="small" style="white-space:pre-wrap;margin:6px 0">${esc(f.findings)}</p><button class="btn danger" data-del="${f.id}" style="padding:3px 10px;font-size:.8rem">Remove</button></div>`).join('') : '<p class="muted">Nothing uploaded yet.</p>'}
      </div></div>`;
    pane.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      try { await Store.removeFinding(b.dataset.del); rerender(); }
      catch (error) { toast(error.message); }
    });
    pane.querySelector('#ff').onsubmit = e => {
      e.preventDefault();
      const v = id => pane.querySelector('#' + id).value.trim();
      if (!v('ft') || !v('fs')) { pane.querySelector('#fe').textContent = 'Title and summary are required.'; return; }
      const finish = async (fileName, fileData) => {
        try {
          await Store.addFinding({ title: v('ft'), office: v('fo'), period: v('fp'), findings: v('fs'), actions: v('fa'), fileName, fileData });
          toast('Findings saved'); rerender();
        } catch (error) { pane.querySelector('#fe').textContent = error.message; }
      };
      const f = pane.querySelector('#ffile').files[0];
      if (!f) return finish('', '');
      if (f.size > 1024 * 1024) { pane.querySelector('#fe').textContent = 'The attachment must be 1 MB or smaller.'; return; }
      const r = new FileReader(); r.onload = () => finish(f.name, r.result); r.readAsDataURL(f);
    };
  }

  O.views = O.views || {};
  O.views.admin = render;
})();
