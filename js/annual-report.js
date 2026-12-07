/* Annual Reports library; documents remain in Google Drive. */
(function () {
  'use strict';
  const O = window.OME, esc = O.esc;
  const DEFAULT_DRIVE_MANAGER = 'https://script.google.com/a/macros/msugensan.edu.ph/s/AKfycbwMJMM3lbQmIGi49M7vchZetDvGHlfrA_6QlchUG543k6WOff3ZNeM9XsruGVmWP0FV/exec';
  let active = 0;
  async function request(action, payload) {
    const response = await fetch('annual_reports_api.php?action=' + action, {method:payload ? 'POST' : 'GET', credentials:'same-origin', cache:'no-store', headers:payload ? {'Content-Type':'application/json'} : {}, body:payload ? JSON.stringify(payload) : undefined});
    let json;try { json=await response.json(); } catch (_) { throw new Error(payload?'The server did not confirm the change. Check the library before retrying.':'The server returned an unexpected response. Please retry.'); }
    if (!response.ok) throw new Error(json.error || 'Could not load annual reports.');
    return json;
  }
  function driveId(value) {
    try {
      const url = new URL(value.trim());
      if (!['drive.google.com','docs.google.com'].includes(url.hostname) || url.protocol !== 'https:') return '';
      const match = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
      const id = match ? match[1] : url.searchParams.get('id');
      return /^[A-Za-z0-9_-]{10,200}$/.test(id || '') ? id : '';
    } catch (_) { return ''; }
  }
  function driveFile(id, key) { return `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media&key=${encodeURIComponent(key)}`; }
  function managerUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === 'script.google.com' && /^(?:\/macros|\/a\/macros\/msugensan\.edu\.ph)\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname) ? url : null;
    } catch (_) { return null; }
  }
  function driveManager(root, data, refresh) {
    const url = managerUrl(data.driveManagerUrl || DEFAULT_DRIVE_MANAGER);
    if (!url) {
      root.querySelector('.ar-feedback').textContent = 'The Drive manager is not configured yet. Deploy the Apps Script and add its web app URL to the site configuration.';
      return;
    }
    const nonce = [...crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, '0')).join('');
    url.searchParams.set('origin', location.origin); url.searchParams.set('token', nonce);
    const dialog = document.createElement('dialog'); dialog.className = 'kpi-dialog ar-manager-dialog'; dialog.setAttribute('aria-label', 'Upload an annual report');
    dialog.innerHTML = '<div class="ar-manager-layout"><header><h2>Upload Annual Report</h2><button type="button" class="kpi-dialog-close" aria-label="Close file manager">×</button></header><p class="ar-manager-note">An OME administrator account and a Google account with folder edit access are needed. <a target="_blank" rel="noopener noreferrer">Open Google sign-in</a></p><iframe title="Google Drive report manager"></iframe></div>';
    dialog.querySelector('iframe').src = url.href; dialog.querySelector('a').href = url.href;
    const previous = document.activeElement; document.body.append(dialog);
    const message = async event => {
      const trusted = event.origin === 'https://script.google.com' || /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/i.test(event.origin);
      const msg = event.data;
      if (!trusted || !msg || msg.channel !== 'ome-annual-drive' || msg.token !== nonce) return;
      if (!/^[A-Za-z0-9_-]{10,200}$/.test(msg.fileId || '')) return;
      try {
        if (msg.type === 'uploaded') {
          if (msg.fileType !== 'pdf' || typeof msg.title !== 'string' || !msg.title.trim() || msg.title.length > 255 || (msg.year && !/^(19|20|21)\d{2}$/.test(String(msg.year)))) return;
          if (!data.rows.some(row => row.drive_file_id === msg.fileId)) await request('save', {id:0, title:msg.title.trim(), report_year:msg.year ? Number(msg.year) : null, file_type:msg.fileType, drive_file_id:msg.fileId});
          await refresh('File uploaded and added to the library.');
        } else if (msg.type === 'deleted') {
          for (const row of data.rows.filter(row => row.drive_file_id === msg.fileId)) await request('delete', {id:Number(row.id)});
          await refresh('File moved to Google Drive trash and removed from the library.');
        }
      } catch (error) { root.querySelector('.ar-feedback').textContent = `Drive changed, but the library update could not be confirmed: ${error.message} Check the Drive folder and library, then retry if needed.`; }
    };
    window.addEventListener('message', message);
    dialog.addEventListener('close', () => { window.removeEventListener('message', message); dialog.remove(); if (previous?.isConnected) previous.focus({preventScroll:true}); });
    dialog.querySelector('button').onclick = () => dialog.close(); dialog.showModal();
  }
  function openDrivePreview(item) {
    const dialog = document.createElement('dialog'); dialog.className = 'ar-reader'; dialog.setAttribute('aria-label', 'Reader: ' + item.title);
    dialog.innerHTML = '<div class="ar-reader-layout ar-reader-drive"><header class="ar-reader-head"><strong></strong><button type="button" class="ar-reader-close" aria-label="Close reader">×</button></header><iframe title="PDF reader" allow="fullscreen"></iframe><footer class="ar-drive-fallback"><span>If the preview is unavailable:</span><a class="ar-drive-open" target="_blank" rel="noopener noreferrer">Open in Google Drive</a><a class="ar-drive-download" target="_blank" rel="noopener noreferrer">Download PDF</a></footer></div>';
    dialog.querySelector('strong').textContent = item.title;
    dialog.querySelector('iframe').src = `https://drive.google.com/file/d/${encodeURIComponent(item.drive_file_id)}/preview`;
    dialog.querySelector('.ar-drive-open').href=`https://drive.google.com/file/d/${encodeURIComponent(item.drive_file_id)}/view`;
    dialog.querySelector('.ar-drive-download').href=`https://drive.google.com/uc?export=download&id=${encodeURIComponent(item.drive_file_id)}`;
    const previous = document.activeElement; document.body.append(dialog);
    dialog.querySelector('.ar-reader-close').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { dialog.remove(); if (previous?.isConnected) previous.focus({preventScroll:true}); });
    dialog.showModal();
  }
  function editDialog(item, onSaved) {
    const dialog = document.createElement('dialog'); dialog.className = 'kpi-dialog ar-edit-dialog';
    dialog.innerHTML = `<form class="kpi-dialog-form" data-editor-form><header><h2>Edit Report Details</h2><button type="button" class="kpi-dialog-close" aria-label="Close dialog">×</button></header><div class="kpi-dialog-body"><p>These details appear in the library. The linked Google Drive file stays the same.</p><label>Report title <input name="title" required maxlength="255" value="${esc(item?.title || '')}"></label><label>Year <input name="year" type="number" min="1900" max="2100" value="${esc(item?.report_year || '')}"></label><input name="type" type="hidden" value="pdf"><p class="ar-form-error" role="alert" hidden></p></div><footer><button type="button" class="btn subtle ar-cancel">Cancel</button><button class="btn" type="submit">Save report</button></footer></form>`;
    const previous = document.activeElement; document.body.append(dialog);
    const form = dialog.querySelector('form'); form.elements.type.value = 'pdf';
    dialog.querySelector('.kpi-dialog-close').onclick = dialog.querySelector('.ar-cancel').onclick = () => dialog.close();
    dialog.addEventListener('close', () => { dialog.remove(); if (previous?.isConnected) previous.focus({preventScroll:true}); });
    form.onsubmit = async event => {
      event.preventDefault(); const error = dialog.querySelector('.ar-form-error'), button = form.querySelector('[type=submit]');
      const id = item.drive_file_id; error.hidden = true;
      button.disabled = true;
      try { await request('save', {id:Number(item?.id || 0),title:form.elements.title.value.trim(),report_year:form.elements.year.value ? Number(form.elements.year.value) : null,file_type:form.elements.type.value,drive_file_id:id}); dialog.close(); await onSaved(); }
      catch (cause) { error.textContent = cause.message; error.hidden = false; button.disabled = false; }
    };
    dialog.showModal();
  }
  async function annualReport(root) {
    const token = ++active;
    root.innerHTML = '<div class="card" role="status">Loading annual reports…</div>';
    let data;
    try { data = await request('data'); if(!Array.isArray(data.rows))throw new Error('The server returned an incomplete library response.'); }
    catch (error) { if (token === active && root.isConnected) {root.innerHTML = `<div class="card ar-empty"><h2>Annual Reports Unavailable</h2><p role="alert">${esc(error.message)}</p><button class="btn" type="button" id="ar-retry-library">Retry</button></div>`;root.querySelector('#ar-retry-library').onclick=()=>annualReport(root);} return; }
    if (token !== active || !root.isConnected || location.hash.split('?')[0] !== '#/annual-report') return;
    root.innerHTML = `<div class="section-head ar-hero"><div><span class="ar-eyebrow">Office of Monitoring and Evaluation · Library</span><h2>Annual Reports</h2><p>Explore the University's annual reports and read them here.</p></div>${data.canEdit ? '<div class="ar-hero-actions"><button type="button" class="btn" id="ar-manager">+ Upload PDF</button></div>' : ''}</div><p class="ar-catalog-status" role="status" aria-live="polite"></p><p class="ar-feedback" role="status" aria-live="polite"></p><p class="ar-year-warning" role="status" hidden></p><form class="ar-year-jump" hidden><label>Jump to report year <select name="year"></select></label><button type="submit">Go</button></form><div id="ar-collection"><section class="ar-feature" aria-label="Latest annual report" hidden></section><section class="ar-shelf" aria-label="Annual report collection"><h3 class="ar-previous-heading" hidden>Previous Reports</h3><div class="ar-grid"></div></section></div>`;
    const grid = root.querySelector('.ar-grid');
    const collection = root.querySelector('#ar-collection'), feature = root.querySelector('.ar-feature'), previousHeading = root.querySelector('.ar-previous-heading');
    let visibleRows = [];
    function reportYear(item) {
      const explicit = Number(item.report_year);
      if (Number.isInteger(explicit) && explicit >= 1900 && explicit <= 2100) return explicit;
      const years = [...new Set(String(item.title || '').match(/\b(?:19|20)\d{2}\b/g) || [])];
      return years.length === 1 ? Number(years[0]) : 0;
    }
    function catalogRows() {
      const seen = new Set();
      const rows = data.rows.filter(row => row.file_type === 'pdf' && /^[A-Za-z0-9_-]{10,200}$/.test(row.drive_file_id))
        .filter(row => !seen.has(row.drive_file_id) && seen.add(row.drive_file_id));
      // Prefer the published 2025 PDF when two saved entries describe that same report.
      const is2025Report = row => reportYear(row) === 2025 && row.title.trim().replace(/\s+/g, ' ').toLowerCase() === '2025 annual report';
      const published = rows.find(row => row.drive_file_id === '1FnAfF-_K-uxID3B8etQPZTZOYochn5s0' && is2025Report(row));
      return rows.filter(row => !published || !is2025Report(row) || row === published)
        .sort((a, b) => reportYear(b) - reportYear(a) || a.title.localeCompare(b.title) || a.drive_file_id.localeCompare(b.drive_file_id));
    }
    function show() {
      const rows = visibleRows = catalogRows();
      const latestYear=rows.length?reportYear(rows[0]):0,latestCount=latestYear?rows.filter(item=>reportYear(item)===latestYear).length:0;
      const latest = latestYear && latestCount===1 ? rows[0] : null;
      const rest = latest ? rows.slice(1) : rows;
      const missingYear=rows.filter(item=>!reportYear(item)).length,warning=root.querySelector('.ar-year-warning');
      warning.hidden=!data.canEdit||(!missingYear&&latestCount<=1);
      warning.textContent=[missingYear?`${missingYear} report${missingYear===1?' has':'s have'} an unknown or ambiguous year. Edit details to set a year.`:'',latestCount>1?`${latestCount} reports share the latest year (${latestYear}); none is featured. Review their years if needed.`:''].filter(Boolean).join(' ');
      const jump=root.querySelector('.ar-year-jump'),yearValues=[...new Set(rows.map(reportYear).filter(Boolean))];jump.hidden=rows.length<8||yearValues.length<2;jump.elements.year.innerHTML=yearValues.map(y=>`<option value="${y}">${y}</option>`).join('');
      const cover = item => `<span class="ar-cover" data-cover="${esc(item.drive_file_id)}"><span class="ar-cover-fallback"><span>ANNUAL REPORT</span><strong>${esc(reportYear(item) || '')}</strong><span>${esc(item.title)}</span></span></span>`;
      const actions = item => data.canEdit ? `<div class="ar-book-actions"><button type="button" data-edit="${esc(item.drive_file_id)}">Edit details</button></div>` : '';
      feature.hidden = !latest;
      feature.dataset.reportYear=latest?String(latestYear):'';
      feature.innerHTML = latest ? `<button type="button" class="ar-feature-cover" data-open="${esc(latest.drive_file_id)}" aria-label="Read ${esc(latest.title)}">${cover(latest)}</button><div class="ar-feature-content"><span class="ar-feature-label">${missingYear?'Latest known dated report':'Latest report'}</span><h3>${esc(latest.title)}</h3><p>Report year · ${esc(reportYear(latest))}</p><button type="button" class="ar-feature-open" data-open="${esc(latest.drive_file_id)}">Open report <span aria-hidden="true">→</span></button>${actions(latest)}</div>` : '';
      previousHeading.hidden = !latest || !rest.length;
      root.querySelector('.ar-shelf').hidden = !!latest && !rest.length;
      grid.innerHTML = rest.length ? rest.map(item => `<article class="ar-book" data-report-year="${reportYear(item)||''}"><button type="button" class="ar-open" data-open="${esc(item.drive_file_id)}" aria-label="Read ${esc(item.title)}">${cover(item)}<span class="ar-book-info"><span class="ar-book-title">${esc(item.title)}</span><span class="ar-book-meta">${esc(reportYear(item) || 'Year not specified')}</span><span class="ar-read-label" aria-hidden="true">Read report <span>↗</span></span></span></button>${actions(item)}</article>`).join('') : latest ? '' : `<div class="card ar-empty">No reports available yet.</div>`;
      rows.forEach(async item => {
        const target = collection.querySelector(`[data-cover="${item.drive_file_id}"]`);
        if (data.driveApiKey && await OMEAnnualReader.cover(driveFile(item.drive_file_id, data.driveApiKey), item.file_type, target)) return;
        if (!target.isConnected) return;
        const img = document.createElement('img');
        img.alt = '';
        img.onload = () => { if (target.isConnected) target.replaceChildren(img); };
        img.src = 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(item.drive_file_id) + '&sz=w400';
      });
    }
    const reload = async (notice = 'Report saved.') => { const next = await request('data');if(!Array.isArray(next.rows))throw new Error('The server returned an incomplete library response.');Object.assign(data, next); if (token === active && root.contains(collection)) { show(); root.querySelector('.ar-feedback').textContent = notice; } };
    root.querySelector('.ar-year-jump').onsubmit=event=>{event.preventDefault();const year=event.currentTarget.elements.year.value,target=collection.querySelector(`[data-report-year="${year}"]`);if(target){target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});target.querySelector('[data-open]')?.focus({preventScroll:true});}};
    root.querySelector('#ar-manager')?.addEventListener('click', () => driveManager(root, data, reload));
    collection.onclick = async event => {
      const button = event.target.closest('button'); if (!button) return;
      const item = visibleRows.find(row => row.drive_file_id === (button.dataset.open || button.dataset.edit || button.dataset.delete)); if (!item) return;
      if (button.dataset.open) {
        if (!data.driveApiKey && item.file_type === 'pdf') return openDrivePreview(item);
        OMEAnnualReader.open({url:driveFile(item.drive_file_id, data.driveApiKey),type:item.file_type,title:item.title,openUrl:`https://drive.google.com/file/d/${encodeURIComponent(item.drive_file_id)}/view`,downloadUrl:`https://drive.google.com/uc?export=download&id=${encodeURIComponent(item.drive_file_id)}`,onUnavailable:() => { if (root.contains(collection)) openDrivePreview(item); }});
      } else if (button.dataset.edit) editDialog(item, reload);
    };
    show();
  }
  O.views['annual-report'] = annualReport;
})();
