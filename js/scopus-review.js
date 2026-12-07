(function () {
  'use strict';
  const O = window.OME, esc = O.esc;
  const text = v => String(v || '').trim();
  const key = v => text(v).normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ');
  const doiKey = v => key(v).replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '').replace(/^doi:\s*/, '').replace(/\/$/, '');
  const eidKey = v => key(v);
  const year = v => { const m = text(v).match(/\b(?:19|20)\d{2}\b/g); return m && new Set(m).size === 1 ? m[0] : ''; };
  function parseCSV(raw) {
    raw = raw.replace(/^\uFEFF/, '');
    const rows = []; let row = [], cell = '', quoted = false, afterQuote = false;
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (quoted) { if (c === '"') { if (raw[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; afterQuote = true; } } else cell += c; }
      else if (c === '"') { if (cell.trim() || afterQuote) throw Error('Invalid quote in CSV. Export the file again from Scopus.'); quoted = true; }
      else if (c === ',') { row.push(cell); cell = ''; afterQuote = false; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && raw[i+1] === '\n') i++; row.push(cell); if (row.some(v => v.trim())) rows.push(row); row = []; cell = ''; afterQuote = false; }
      else { if (afterQuote && !/\s/.test(c)) throw Error('Invalid characters after a quoted value in the CSV.'); if (!afterQuote) cell += c; }
    }
    if (quoted) throw Error('The CSV contains an unfinished quoted value.');
    row.push(cell); if (row.some(v => v.trim())) rows.push(row);
    if (rows.length < 2) throw Error('The CSV has no publication records.');
    const headers = rows.shift().map(h => key(h).replace(/[^a-z0-9]+/g, ' ').trim());
    const find = (...names) => { const i = headers.findIndex(h => names.includes(h)); return r => i < 0 ? '' : text(r[i]); };
    if (!headers.includes('title')) throw Error('The CSV needs a Title column. Export documents from Scopus in CSV format.');
    const title=find('title'), date=find('year'), venue=find('source title'), vol=find('volume'), issue=find('issue'), doi=find('doi'), eid=find('eid'), authors=find('author full names','authors');
    return rows.map((r,i) => {
      const volume=vol(r), number=issue(r), names=authors(r).split(';').map(v => v.trim().replace(/\s*\(\d+\)\s*$/, '')).filter(Boolean);
      return {line:i+2, source_volume:volume, source_issue:number, publication_title:title(r), publication_date:date(r), publication_venue:venue(r), volume_issue:volume && number ? `${volume} (${number})` : volume || (number ? `(${number})` : ''), doi:doi(r), scopus_eid:eid(r), authors:names};
    }).filter(r=>r.publication_title);
  }
  function mergeDraft(record, group) {
    const r=group[0], draft={...record, publication_date: year(record.publication_date)===year(r.publication_date) ? r.publication_date : (record.publication_date || r.publication_date)};
    for(const f of ['publication_title','publication_venue','volume_issue','doi','scopus_eid']) if(!text(draft[f])) draft[f]=r[f]||'';
    return draft;
  }
  // Initials can suggest the same author, but must not merge ambiguous names.
  function authorSignature(value) {
    const normalized = text(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
    const words = part => (part.match(/[\p{L}\p{N}]+/gu) || []);
    let surname, given;
    if (normalized.includes(',')) {
      const pieces = normalized.split(',');
      if (pieces.length !== 2) return '';
      const family = words(pieces[0]); given = words(pieces[1]);
      if (family.length !== 1) return '';
      surname = family[0];
    } else {
      const parts = words(normalized);
      if (parts.length < 2) return '';
      if (parts.slice(1).every(part => part.length === 1)) { surname = parts[0]; given = parts.slice(1); }
      else { surname = parts[parts.length - 1]; given = parts.slice(0, -1); }
    }
    if (!surname || !given.length) return '';
    return surname + '|' + given.map(part => part[0]).join('');
  }
  function compareAuthors(source, group) {
    const incoming = source.map(key).filter(Boolean), existing = group.map(row => key(row.author_name)).filter(Boolean);
    if (!incoming.length) return 'unknown';
    if (incoming.length !== existing.length) return 'different';
    if (JSON.stringify([...incoming].sort()) === JSON.stringify([...existing].sort())) return 'exact';
    const a = incoming.map(authorSignature), b = existing.map(authorSignature);
    if (a.some(x => !x) || b.some(x => !x) || new Set(a).size !== a.length || new Set(b).size !== b.length) return 'different';
    return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort()) ? 'initials' : 'different';
  }
  function compare(records, groups) {
    const eidMap=new Map(), doiMap=new Map();
    const add=(map,k,g)=>{ if (!k) return; if (!map.has(k)) map.set(k,new Set()); map.get(k).add(g); };
    groups.forEach(g=>g.forEach(r=>{add(eidMap,eidKey(r.scopus_eid),g);add(doiMap,doiKey(r.doi),g);}));
    const sourceEids=new Map(), sourceDois=new Map();
    records.forEach(r=>{ for (const [m,k] of [[sourceEids,eidKey(r.scopus_eid)],[sourceDois,doiKey(r.doi)]]) if(k)m.set(k,(m.get(k)||0)+1); });
    const used=new Set();
    const results=records.map(record=>{
      const e=eidKey(record.scopus_eid), d=doiKey(record.doi), eMatches=eidMap.get(e)||new Set(), dMatches=doiMap.get(d)||new Set();
      const candidates=new Set([...eMatches,...dMatches]);
      if ((e && sourceEids.get(e)>1)||(d && sourceDois.get(d)>1)||candidates.size>1) return {record,status:'Needs review',reason:'Duplicate or conflicting identifiers; compare manually.',group:null};
      let group=[...candidates][0]; let suggested=false;
      if (!group) {
        const matches=groups.filter(g=>key(g[0].publication_title)===key(record.publication_title));
        if(matches.length===1){group=matches[0];suggested=true;}
        else if(matches.length>1)return {record,status:'Needs review',reason:'More than one existing publication has this title and year.',group:null};
      }
      if (!group) return {record,status:'New',reason:'No identifier or exact title and year match found.',group:null};
      used.add(group);
      if (Number(group[0].is_unpublished)) return {record,group,status:'Unpublished',reason:'This publication is stored in Unpublished Publications. Restore it before updating.'};
      const r=group[0];
      const groupEids=new Set(group.map(x=>eidKey(x.scopus_eid)).filter(Boolean)), groupDois=new Set(group.map(x=>doiKey(x.doi)).filter(Boolean));
      if(groupEids.size>1||groupDois.size>1||(e&&groupEids.size&&!groupEids.has(e))||(d&&groupDois.size&&!groupDois.has(d))) return {record,status:'Needs review',reason:'The stored and exported identifiers differ. Verify before changing this publication.',group};
      const diffs=[];
      for(const [field,label] of [['publication_title','Title'],['publication_venue','Source'],['volume_issue','Volume / issue'],['doi','DOI'],['scopus_eid','EID']]) if(text(record[field]) && (field==='doi'?doiKey(record[field])!==doiKey(r[field]):key(record[field])!==key(r[field]))) diffs.push(label);
      if(year(record.publication_date)&&year(record.publication_date)!==year(r.publication_date)) diffs.push('Year');
      const authorMatch = compareAuthors(record.authors, group);
      if (authorMatch === 'different') diffs.push('Authors (verify manually)');
      const draft=mergeDraft(record,group);
      return {record,group,draft,differences:diffs,status:suggested?'Needs matching':diffs.length?'Changes found':'Matched', reason:suggested?'Exact title match; confirm that this is the same publication.':diffs.length?'Review: '+diffs.join(', '):(authorMatch === 'initials' ? 'Details match; author names match by surname and initials. Verify identities if needed.' : 'Identifiers and available publication details match.')};
    });
    return {results, missing:groups.filter(g=>!Number(g[0].is_unpublished) && !used.has(g) && g.some(r=>eidKey(r.scopus_eid)||doiKey(r.doi)) && !g.some(r=>(eidKey(r.scopus_eid)&&sourceEids.has(eidKey(r.scopus_eid)))||(doiKey(r.doi)&&sourceDois.has(doiKey(r.doi))))), unidentifiedGroups:groups.filter(g=>!Number(g[0].is_unpublished) && !used.has(g) && !g.some(r=>eidKey(r.scopus_eid)||doiKey(r.doi)))};
  }
  const csvFields=[['publication_title','Publication title'],['publication_date','Publication year'],['publication_venue','Journal / source'],['volume_issue','Volume / issue'],['doi','DOI'],['scopus_eid','EID']];
  const updateOptions=[...csvFields,['author_name','Authors (add missing)']];
  function excludeMatches(record, groups, fields) {
    return fields.some(field=>groups.some(group=>group.some(row=>{
      if (field==='author_name') return record.authors.some(name=>key(name) && key(name)===key(row.author_name));
      const v=record[field]; if (!text(v)) return false;
      if (field==='publication_date') return !!year(v) && year(v)===year(row[field]);
      if (field==='doi') return !!doiKey(v) && doiKey(v)===doiKey(row[field]);
      return key(v)!=='' && key(v)===key(row[field]);
    })));
  }
  function mergedVolume(record, previous) {
    if (!record.source_volume && !record.source_issue) return text(previous);
    const current=text(previous), match=current.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
    const v=record.source_volume || (match?match[1].trim():current), n=record.source_issue || (match?match[2].trim():'');
    return v && n ? v+' ('+n+')' : v || (n?'('+n+')':'');
  }
  function selectedDraft(record, group, fields) {
    const first=group[0], out={};
    for (const [field] of csvFields) {
      let incoming=record[field] || '';
      if(field==='volume_issue') incoming=mergedVolume(record,first[field]);
      if(field==='publication_date' && year(incoming)===year(first[field])) incoming=first[field];
      const changes=fields.includes(field) && (field==='volume_issue' ? Boolean(record.source_volume || record.source_issue) : Boolean(text(incoming)));
      if (!changes && group.some(r=>text(r[field])!==text(first[field]))) throw Error('Authors have different existing '+field+' values. Review this publication individually.');
      out[field]=changes ? incoming : text(first[field]);
    }
    return out;
  }
  // Never remove existing authors or overwrite their affiliations during CSV import.
  function mergeAuthors(record, group, includeAuthors) {
    const authors=group.map(row=>({id:Number(row.id),author_name:row.author_name||'',school:row.school||'',college:row.college||'',department:row.department||''}));
    if (!includeAuthors || !record.authors.length) return authors;
    const assigned=new Set(), newNames=new Set();
    for (const raw of record.authors) {
      const name=text(raw), nameKey=key(name), signature=authorSignature(name);
      if (!name || newNames.has(nameKey)) throw Error('The CSV author list contains a duplicate or blank name. Review this publication individually.');
      newNames.add(nameKey);
      const exact=authors.map((a,i)=>key(a.author_name)===nameKey?i:-1).filter(i=>i>=0);
      const possible=exact.length ? exact : signature ? authors.map((a,i)=>authorSignature(a.author_name)===signature?i:-1).filter(i=>i>=0) : [];
      if (possible.length>1 || (possible.length===1 && assigned.has(possible[0]))) throw Error('The author name '+name+' is ambiguous. Review this publication individually.');
      if (possible.length===1) assigned.add(possible[0]);
      else { if (authors.length>=200) throw Error('This publication exceeds the author limit.'); authors.push({id:0,author_name:name,school:'',college:'',department:''}); assigned.add(authors.length-1); }
    }
    return authors;
  }
  function scopeMissing(comparison, groups, scope, selectedYear) {
    if (scope==='partial' || (scope==='year' && !selectedYear)) return {missing:[], unidentified:[], undated:0};
    const inScope=g=>scope==='all' || year(g[0].publication_date)===selectedYear;
    return {missing:comparison.missing.filter(inScope), unidentified:comparison.unidentifiedGroups.filter(inScope), undated:scope==='year' ? groups.filter(g=>!Number(g[0].is_unpublished) && !year(g[0].publication_date)).length : 0};
  }
  function compareWebsiteToCsv(records, groups, selectedYear, isRelevant) {
    const source=records.filter(r=>!selectedYear || year(r.publication_date)===selectedYear);
    const website=groups.filter(g=>!Number(g[0].is_unpublished) && isRelevant(g) && (!selectedYear || year(g[0].publication_date)===selectedYear));
    const results=website.map(group=>{
      const ids=new Set(group.map(r=>eidKey(r.scopus_eid)).filter(Boolean)), dois=new Set(group.map(r=>doiKey(r.doi)).filter(Boolean));
      const sameId=source.map((r,i)=>(eidKey(r.scopus_eid)&&ids.has(eidKey(r.scopus_eid)))||(doiKey(r.doi)&&dois.has(doiKey(r.doi))) ? i : -1).filter(i=>i>=0);
      const title=source.map((r,i)=>key(r.publication_title)===key(group[0].publication_title) && (!year(r.publication_date)||!year(group[0].publication_date)||year(r.publication_date)===year(group[0].publication_date)) ? i : -1).filter(i=>i>=0);
      if (ids.size>1 || dois.size>1 || sameId.length>1) return {group,status:'uncertain',reason:'Duplicate or conflicting identifiers need manual review.'};
      if (sameId.length===1) {
        const r=source[sameId[0]], e=eidKey(r.scopus_eid), d=doiKey(r.doi);
        if ((e&&ids.size&&!ids.has(e)) || (d&&dois.size&&!dois.has(d))) return {group,status:'uncertain',reason:'One identifier matches, but another differs.'};
        return {group,status:'matched',sourceIndex:sameId[0]};
      }
      if (title.length>1) return {group,status:'uncertain',reason:'Multiple CSV records share this title and year.'};
      if (title.length===1) {
        const r=source[title[0]], e=eidKey(r.scopus_eid), d=doiKey(r.doi);
        if ((e&&ids.size&&!ids.has(e)) || (d&&dois.size&&!dois.has(d))) return {group,status:'uncertain',reason:'The title matches, but identifiers differ.'};
        return {group,status:'matched',sourceIndex:title[0]};
      }
      return {group,status:'missing',reason:'No matching DOI, EID, or exact title was found in the CSV.'};
    });
    const bySource=new Map();results.forEach(item=>{if(item.status==='matched'){const list=bySource.get(item.sourceIndex)||[];list.push(item);bySource.set(item.sourceIndex,list);}});
    for (const items of bySource.values()) if(items.length>1) for(const item of items){item.status='uncertain';item.reason='Multiple website publications match the same CSV row; check for duplicates.';}
    return {source,website,results,missingYearInCsv:selectedYear?records.filter(r=>!year(r.publication_date)).length:0,missingYearOnSite:selectedYear?groups.filter(g=>!Number(g[0].is_unpublished)&&isRelevant(g)&&!year(g[0].publication_date)).length:0};
  }
  function csvIdentity(record) {
    return [key(record.publication_title), doiKey(record.doi), eidKey(record.scopus_eid)]
      .map((value, index) => value && ['title:', 'doi:', 'eid:'][index] + value).filter(Boolean);
  }

  function csvOnlyRows(records, groups, source, saved) {
    const onSite = new Set();
    for (const group of groups) {
      for (const row of group) csvIdentity(row).forEach(id => onSite.add(id));
    }
    const occurrences = new Map();
    for (const row of records) {
      for (const id of csvIdentity(row)) occurrences.set(id, (occurrences.get(id) || 0) + 1);
    }
    return source.flatMap(record => {
      const ids = csvIdentity(record);
      if (saved.has(record) || ids.some(id => onSite.has(id))) return [];
      return [{record, possibleDuplicate:ids.some(id => occurrences.get(id) > 1)}];
    });
  }

  function csvOnlyList(rows) {
    const items = rows.map(({record, possibleDuplicate}, i) => {
      const meta = [record.publication_date, record.publication_venue, record.doi && 'DOI: ' + record.doi, record.scopus_eid && 'EID: ' + record.scopus_eid].filter(Boolean);
      return `<article class="scopus-item"><div><p class="muted small">CSV row ${record.line}</p><strong>${esc(record.publication_title)}</strong>
        ${meta.length ? `<p class="small">${meta.map(esc).join(' · ')}</p>` : ''}
        ${record.authors.length ? `<p class="muted small">${record.authors.map(esc).join('; ')}</p>` : ''}
        ${possibleDuplicate ? '<p class="small">Another CSV row shares this title or identifier. Check both before saving.</p>' : ''}
        </div><button type="button" class="btn btn-outline" data-edit-csv-only="${i}">Edit and Add</button></article>`;
    });
    return `<section class="scopus-comparison-list" aria-labelledby="scopus-csv-only-title"><h3 id="scopus-csv-only-title">CSV Rows Missing From the Website (${rows.length})</h3>
      ${rows.length ? '<p class="muted small">These rows have no matching DOI, Scopus EID, or exact title among active or unpublished website records. Review the publication and author affiliations before saving.</p><div class="scopus-review-list">' + items.join('') + '</div>' : '<p class="muted">No CSV-only rows to add for this selection.</p>'}</section>`;
  }

  function mount({container,open,getGroups,review,apply,archive,isRelevant}) {
    if (!container) return;
    container.innerHTML=`<details class="card scopus-review"><summary class="scopus-review-heading"><span class="scopus-heading-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3.5h8l4 4V20.5H6z" stroke-linejoin="round"/><path d="M14 3.5v4h4M9 11h6M9 14h6M9 17h4" stroke-linecap="round"/></svg></span><span class="scopus-heading-copy"><span class="scopus-eyebrow">Publication Management</span><span class="scopus-heading-title">Review Scopus CSV</span><span class="scopus-heading-caption">Compare your export with saved publications</span></span><span class="scopus-heading-toggle" aria-hidden="true"></span></summary><div class="scopus-review-body"><div class="scopus-intro"><div><h3>Compare Your Publications</h3><p>Choose a Scopus export to review new records and proposed changes.</p></div><span class="scopus-review-badge">Review before saving</span></div><div class="scopus-task"><label for="scopus-task">What would you like to do?<select id="scopus-task"><option value="missing">Find publications missing from either list</option><option value="import">Import or update from the CSV</option></select></label></div><div class="scopus-upload"><div class="scopus-upload-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 16V4m-4 4 4-4 4 4M5 15v4a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-4" stroke-linecap="round" stroke-linejoin="round"/></svg></div><div class="scopus-upload-content"><label for="scopus-csv"><span class="scopus-step-number">1</span> Choose a Scopus CSV file</label><p id="scopus-file-help">CSV format · Maximum file size: 10 MB</p><input id="scopus-csv" type="file" accept=".csv,text/csv" aria-describedby="scopus-file-help scopus-fields-help"><p id="scopus-fields-help" class="scopus-fields-help">Include title, year, source title, volume, issue, authors, DOI and EID when available.</p></div></div><div id="scopus-check-options" class="scopus-check-options"><div class="scopus-check-grid"><label for="scopus-check-year">Compare publication year<select id="scopus-check-year"><option value="">All years</option></select></label><label for="scopus-check-campus">Website records<select id="scopus-check-campus"><option value="all">All active publications on the website</option><option value="gsc">MSU–General Santos only</option></select></label></div><p class="muted small">Compare both lists, then choose Edit and Add to review a CSV-only row before saving. Select MSU–General Santos only to include publications with at least one recorded MSU–General Santos author affiliation.</p></div><div class="scopus-scope" id="scopus-import-scope" hidden><div class="scopus-scope-heading"><span class="scopus-step-number">2</span><div><strong>Set the CSV Coverage</strong><p>Choose how much of the same Scopus search your export contains.</p></div></div><div class="scopus-scope-grid"><label for="scopus-coverage">Export coverage<select id="scopus-coverage"><option value="partial">Partial or uncertain — no missing check</option><option value="year">All publications for one year</option><option value="all">All publications for all years</option></select></label><label for="scopus-coverage-year" id="scopus-year-label" hidden>Publication year<select id="scopus-coverage-year"><option value="">Select a year</option></select></label></div><p class="scopus-scope-note">A publication missing from an export is not automatically unpublished. Verify it in Scopus and the publisher's records.</p></div><div class="scopus-results" aria-live="polite"></div></div></details>`;
    const details=container.querySelector('details'), input=container.querySelector('#scopus-csv'), result=container.querySelector('.scopus-results'), coverage=container.querySelector('#scopus-coverage'), coverageYear=container.querySelector('#scopus-coverage-year'), yearLabel=container.querySelector('#scopus-year-label'), task=container.querySelector('#scopus-task'), checkOptions=container.querySelector('#scopus-check-options'), checkYear=container.querySelector('#scopus-check-year'), checkCampus=container.querySelector('#scopus-check-campus'), importScope=container.querySelector('#scopus-import-scope');
    const savedCsvRows = new WeakSet();
    let records=null, optionsOpen=true; const reviewed = new Map(), selected = new Set(), excludedFields = new Set(), updateFields = new Set(); let busy=false;
    open.addEventListener('click',()=>{details.open=true;details.scrollIntoView({behavior:'smooth',block:'start'});input.focus();});
    function render() {
      if (!records) return;
      if (task.value==='missing') {
        const groups = getGroups();
        const resultSet=compareWebsiteToCsv(records,groups,checkYear.value,checkCampus.value==='gsc' ? isRelevant : () => true), missing=resultSet.results.filter(r=>r.status==='missing'), uncertain=resultSet.results.filter(r=>r.status==='uncertain');
        if (checkYear.value && !resultSet.source.length) { result.innerHTML=`<div class="scopus-comparison-warning" role="status">The CSV has no records for ${esc(checkYear.value)}. Choose the correct year or check your CSV before comparing.</div>`; return; }
        const csvOnly = csvOnlyRows(records, groups, resultSet.source, savedCsvRows);
        const cards=(items,empty)=>items.length ? items.map(item=>{const r=item.group[0];return `<article class="scopus-comparison-item"><div><strong>${esc(r.publication_title)}</strong><p>${esc(r.publication_date || 'Year unavailable')} · ${esc(r.publication_venue || 'Source unavailable')}</p><p>${r.doi?'DOI: '+esc(r.doi):'No DOI'} · ${r.scopus_eid?'EID: '+esc(r.scopus_eid):'No EID'}</p><p class="muted small">${esc(item.reason)}</p><details><summary>View Website Authors</summary><ul>${item.group.map(a=>`<li>${esc(a.author_name || 'Unknown author')} — ${esc([a.school,a.college,a.department].filter(Boolean).join(' · ') || 'Affiliation unavailable')}</li>`).join('')}</ul></details></div></article>`;}).join('') : `<p class="muted">${empty}</p>`;
        result.innerHTML=`<div class="scopus-comparison-summary" role="status"><div><span>Website publications</span><strong>${resultSet.website.length}</strong></div><div><span>CSV rows</span><strong>${resultSet.source.length}</strong></div><div><span>Missing from CSV</span><strong>${missing.length}</strong></div><div><span>Needs verification</span><strong>${uncertain.length}</strong></div></div><p class="scopus-comparison-note">Use the same year, campus and search scope for both lists. CSV rows may include other campuses or duplicate publications. A missing result can also be caused by a different title, date or identifier; it is not proof that a publication is unpublished.</p>${resultSet.missingYearInCsv || resultSet.missingYearOnSite ? `<p class="scopus-comparison-note">Year unavailable: ${resultSet.missingYearInCsv} CSV row(s) and ${resultSet.missingYearOnSite} website publication(s) were excluded from this year’s comparison.</p>`:''}${csvOnlyList(csvOnly)}<section class="scopus-comparison-list"><h3>Website Publications Missing from the Provided CSV</h3>${cards(missing,'All comparable website publications were found in the CSV.')}</section>${uncertain.length ? `<section class="scopus-comparison-list"><h3>Possible Matches to Verify</h3>${cards(uncertain,'')}</section>`:''}`;
        result.querySelectorAll('[data-edit-csv-only]').forEach(button => {
          button.addEventListener('click', () => {
            const record = csvOnly[Number(button.dataset.editCsvOnly)].record;
            review(null, record, () => { savedCsvRows.add(record); render(); });
          });
        });
        return;
      }
      const comparison=compare(records,getGroups()), yearPresent=records.some(r=>year(r.publication_date)===coverageYear.value), validYear=coverage.value!=='year'||(coverageYear.value && yearPresent), scoped=scopeMissing(comparison,getGroups(),validYear?coverage.value:'partial',coverageYear.value), missing=scoped.missing, unidentified=scoped.unidentified;
      const snapshot = group => JSON.stringify(group.map(r=>[r.id,r.publication_title,r.publication_date,r.publication_venue,r.volume_issue,r.doi,r.scopus_eid,r.author_name,r.school,r.college,r.department,r.is_unpublished]).sort((a,b)=>Number(a[0])-Number(b[0])));
      const results=comparison.results.map((item,index)=> reviewed.get(index) && item.group && reviewed.get(index)===snapshot(item.group) ? {...item,status:'Matched',reason:'Reviewed and confirmed for this CSV.'} : item);
      const groups=getGroups();
      const excluded=results.map(item=>excludeMatches(item.record,groups,[...excludedFields]));
      const eligible=item => item.status==='New' ? item.record.authors.length>0 && item.record.authors.length<=50 : !!item.group && ['Needs matching','Changes found'].includes(item.status);
      const visible=results.map((item,index)=>({item,index})).filter(({item,index})=>item.status!=='Matched' && !excluded[index]);
      const usable=visible.filter(({item})=>eligible(item));
      for (const i of [...selected]) if (!usable.some(x=>x.index===i)) selected.delete(i);
      const counts=['New','Changes found','Needs matching','Needs review','Unpublished','Matched'].map(status=>`${status}: ${results.filter(x=>x.status===status).length}`).join(' · ');
      const controls=`<div class="scopus-select-panel"><details class="scopus-advanced" ${optionsOpen?'open':''}><summary><span class="scopus-step-number">3</span><span>Import options <small>Choose rows and fields</small></span></summary><div class="scopus-options-grid"><fieldset><legend>Exclude CSV Rows When Any Selected Field Already Matches</legend><p class="muted small">A match in any existing record, including unpublished records, excludes that entire CSV row. Leave unchecked to exclude none.</p><div class="scopus-field-options">${[...csvFields,['author_name','Author']].map(([field,label])=>`<label><input type="checkbox" data-exclude="${field}" ${excludedFields.has(field)?'checked':''} ${busy?'disabled':''}> ${esc(label)}</label>`).join('')}</div></fieldset><fieldset><legend>Fields to Import or Update</legend><p class="muted small">Only checked fields with values in the CSV are changed. Selecting Authors adds missing names without removing existing authors. New authors have blank affiliations. A title and author are required for new records.</p><div class="scopus-field-options">${updateOptions.map(([field,label])=>`<label><input type="checkbox" data-update-field="${field}" ${updateFields.has(field)?'checked':''} ${busy?'disabled':''}> ${esc(label)}</label>`).join('')}</div></fieldset></div></details><div class="scopus-batch-actions"><label><input type="checkbox" id="scopus-select-all" ${usable.length && usable.every(x=>selected.has(x.index))?'checked':''} ${!usable.length||busy?'disabled':''}> Select all eligible rows (${usable.length})</label><span>${selected.size} selected · ${excluded.filter(Boolean).length} excluded</span><button class="btn" type="button" id="scopus-apply-selected" ${!selected.size||!updateFields.size||busy?'disabled':''}>Import selected rows</button></div><p class="muted small">New records use the exported author names with blank affiliations; verify and complete them afterward. Conflicting or unpublished records require individual review.</p></div>`;
      result.innerHTML=`${controls}<p role="status"><strong>${esc(counts)}</strong></p><p class="muted small">Existing authors and affiliations are preserved when reviewing a match. Check author lists and affiliations manually; Scopus names are not automatically linked to faculty. Manual author confirmations last while this CSV remains loaded.</p>${visible.length ? '' : '<p class="muted">No records need review.</p>'}<div class="scopus-review-list">${visible.map(({item:x,index:i})=>`<article class="scopus-item">${eligible(x)?`<label class="scopus-row-select"><input type="checkbox" data-select-row="${i}" ${selected.has(i)?'checked':''} ${busy?'disabled':''}><span class="scopus-visually-hidden">Select ${esc(x.record.publication_title)}</span></label>`:''}<div><strong>${esc(x.record.publication_title)}</strong><p class="small">${esc(x.status)} · ${esc(x.reason)}</p><p class="muted small">${esc(x.record.publication_date || 'Year unavailable')} · ${esc(x.record.publication_venue || 'Source unavailable')} ${x.record.doi?' · DOI: '+esc(x.record.doi):''} ${x.record.scopus_eid?' · EID: '+esc(x.record.scopus_eid):''}</p>${x.record.authors.length?`<p class="muted small">Scopus authors: ${esc(x.record.authors.join('; '))}</p>`:''}</div>${x.group||x.status==='New'?`<button class="btn btn-outline" type="button" data-review="${i}" ${busy?'disabled':''}>${x.group?'Review match':'Review new publication'}</button>`:''}${!x.group?`<details class="scopus-manual"><summary>Match to an Existing Publication</summary><label>Select the existing publication<select data-match="${i}"><option value="">Choose a publication</option>${getGroups().map((g,j)=>`<option value="${j}">${esc(g[0].publication_title)} · ${esc(g[0].publication_date)}</option>`).join('')}</select></label><button class="btn btn-outline" type="button" data-manual="${i}" ${busy?'disabled':''}>Review selected match</button></details>`:''}</article>`).join('')}</div>${coverage.value!=='partial' && validYear ? `<section class="scopus-missing"><div class="scopus-missing-head"><h3>Publications to Check ${coverage.value==='year'?'· '+esc(coverageYear.value):'· All Years'}</h3><p>Not found in this CSV does not establish a change in publication or indexing status. Verify each record before moving it.</p></div><details><summary>Not Found in This Export (${missing.length})</summary>${missing.length ? missing.map((group,i)=>`<article class="scopus-missing-item"><span>${esc(group[0].publication_title)} <small>${esc(group[0].publication_date)}</small></span><button type="button" class="btn btn-outline" data-archive-kind="missing" data-archive-index="${i}" ${busy?'disabled':''}>Move to unpublished</button></article>`).join('') : '<p class="muted small">No identified records were missing from this export.</p>'}</details><details><summary>Unable to Verify Automatically (${unidentified.length})</summary><p class="muted small">These records have no DOI or EID and did not match a title in this CSV. Check them manually.</p>${unidentified.map((group,i)=>`<article class="scopus-missing-item"><span>${esc(group[0].publication_title)} <small>${esc(group[0].publication_date)}</small></span><button type="button" class="btn btn-outline" data-archive-kind="unidentified" data-archive-index="${i}" ${busy?'disabled':''}>Move to unpublished</button></article>`).join('')}</details>${scoped.undated ? `<p class="muted small">${scoped.undated} active publication(s) have no identifiable year and were excluded from this year's check.</p>`:''}</section>` : coverage.value==='year' ? '<p class="muted small">'+(coverageYear.value?'The CSV contains no records dated '+esc(coverageYear.value)+'. Check the chosen file or year before running a missing-record check.':'Select the year covered by the complete export to check for missing records.')+'</p>' : ''}`;
      const advanced=result.querySelector('.scopus-advanced'); advanced.addEventListener('toggle',()=>{optionsOpen=advanced.open;});
      result.querySelectorAll('[data-archive-index]').forEach(button=>button.addEventListener('click',async()=>{const list=button.dataset.archiveKind==='missing'?missing:unidentified, group=list[Number(button.dataset.archiveIndex)];if(!group || !await omeConfirm({title:'Move Publication to Unpublished?',message:`Move “${group[0].publication_title}” and all its authors to Unpublished Publications? Its absence from this CSV alone is not proof; verify its status first.`,action:'Move to unpublished'}))return;button.disabled=true;try{await archive(group);render();}catch(error){alert(error.message);button.disabled=false;}}));
      result.querySelectorAll('[data-exclude]').forEach(input=>input.addEventListener('change',()=>{if(input.checked)excludedFields.add(input.dataset.exclude);else excludedFields.delete(input.dataset.exclude);const selector=`[data-exclude="${input.dataset.exclude}"]`;render();result.querySelector(selector)?.focus();}));
      result.querySelectorAll('[data-update-field]').forEach(input=>input.addEventListener('change',()=>{if(input.checked)updateFields.add(input.dataset.updateField);else updateFields.delete(input.dataset.updateField);const selector=`[data-update-field="${input.dataset.updateField}"]`;render();result.querySelector(selector)?.focus();}));
      result.querySelectorAll('[data-select-row]').forEach(input=>input.addEventListener('change',()=>{const i=Number(input.dataset.selectRow);if(input.checked)selected.add(i);else selected.delete(i);render();result.querySelector(`[data-select-row="${i}"]`)?.focus();}));
      result.querySelector('#scopus-select-all').addEventListener('change',event=>{usable.forEach(x=>event.target.checked?selected.add(x.index):selected.delete(x.index));render();});
      result.querySelector('#scopus-apply-selected').addEventListener('click',async()=>{
        if(!selected.size || !updateFields.size || busy)return;
        const indices=[...selected].sort((a,b)=>a-b), fieldNames=updateOptions.filter(([f])=>updateFields.has(f)).map(([,label])=>label).join(', ');
        const newCount=indices.filter(i=>results[i].status==='New').length;
        if(!await omeConfirm({title:'Import Selected Publications?',message:`Import ${indices.length} selected rows? Fields: ${fieldNames}. ${newCount ? newCount+' new publications will use CSV author names with blank affiliations. ' : ''}Existing author affiliations and unchecked fields will be kept.`,action:'Import selected rows'}))return;
        busy=true;input.disabled=true;coverage.disabled=true;coverageYear.disabled=true;render();let done=0, skipped=0, excludedCount=0, unchangedCount=0, unavailableCount=0;const errors=[];
        for(const i of indices){
          try {
            const current=compare(records,getGroups()).results[i], record=records[i];
            if (excludeMatches(record,getGroups(),[...excludedFields])) { skipped++;excludedCount++;continue; }
            if(current.status==='New'){
              if(!record.authors.length || record.authors.length>50)throw Error('Add this publication individually and review its authors.');
              const body={publication_title:record.publication_title,publication_date:'',publication_venue:'',volume_issue:'',doi:'',scopus_eid:'',authors:record.authors.map(author_name=>({author_name,school:'',college:'',department:''})),import_guard:true};
              for(const [field] of csvFields)if(field!=='publication_title'&&updateFields.has(field)&&text(record[field]))body[field]=record[field];
              await apply('save-publication',body);
            } else if(current.group && ['Needs matching','Changes found'].includes(current.status)) {
              const group=current.group, values=selectedDraft(record,group,[...updateFields]);
              const shared=['publication_title','publication_date','publication_venue','volume_issue','doi','scopus_eid'];
              const authors=mergeAuthors(record,group,updateFields.has('author_name'));
              const changed=shared.some(field=>group.some(row=>text(row[field])!==text(values[field]))) || authors.length!==group.length;
              if(!changed){skipped++;unchangedCount++;continue;}
              const allFields=[...shared,'author_name','school','college','department'];
              const originals=group.map(row=>({id:Number(row.id),...Object.fromEntries(allFields.map(field=>[field,String(row[field]||'')]))}));
              await apply('update-publication',{...values,originals,authors});
            } else { skipped++;unavailableCount++;continue; }
            selected.delete(i);done++;
          } catch(error) { errors.push(records[i].publication_title+': '+error.message); break; }
        }
        busy=false;input.disabled=false;coverage.disabled=false;coverageYear.disabled=false;render();
        alert(`Imported ${done} selected row(s). Skipped ${skipped} (${unchangedCount} had no changes in the selected fields, ${excludedCount} matched exclusions, ${unavailableCount} no longer eligible).${errors.length?' Stopped: '+errors[0]+' Check the records before retrying.':''}`);
      });
      async function afterSave(index) {
        const latest=compare(records,getGroups()).results[index];
        if (latest && latest.group && ['Needs matching','Changes found'].includes(latest.status)) {
          const differences=latest.differences || [];
          const onlyAuthors=differences.length===1 && differences[0]==='Authors (verify manually)';
          if ((differences.length===0 || onlyAuthors) && (!onlyAuthors || await omeConfirm({title:'Confirm Author Match?',message:'The saved author names still differ from the Scopus export. Have you verified that they refer to the same authors?',action:'Confirm author match'}))) reviewed.set(index,snapshot(latest.group));
        }
        render();
      }
      result.querySelectorAll('[data-manual]').forEach(button=>button.addEventListener('click',()=>{const i=Number(button.dataset.manual), selected=result.querySelector(`[data-match="${i}"]`).value;if(selected==='')return;const group=getGroups()[Number(selected)];if(group)review(group,mergeDraft(results[i].record,group),()=>afterSave(i));}));
      result.querySelectorAll('[data-review]').forEach(button=>button.addEventListener('click',()=>{const i=Number(button.dataset.review),x=results[i];review(x.group,x.draft||x.record,()=>afterSave(i));}));
    }
    input.addEventListener('change',async()=>{records=null;reviewed.clear();selected.clear();result.textContent='';const file=input.files[0];if(!file)return;if(file.size>10*1024*1024){result.textContent='Choose a CSV file smaller than 10 MB.';return;}try{records=parseCSV(await file.text());if(!records.length)throw Error('The CSV contains no publication titles.');const years=[...new Set([...records.map(r=>year(r.publication_date)),...getGroups().map(g=>year(g[0].publication_date))].filter(Boolean))].sort((a,b)=>Number(b)-Number(a));coverageYear.innerHTML='<option value="">Select a year</option>'+years.map(y=>`<option value="${esc(y)}">${esc(y)}</option>`).join('');checkYear.innerHTML='<option value="">All years</option>'+years.map(y=>`<option value="${esc(y)}">${esc(y)}</option>`).join('');const csvYears=[...new Set(records.map(r=>year(r.publication_date)).filter(Boolean))];checkYear.value=csvYears.length===1?csvYears[0]:'';render();}catch(e){result.textContent=e.message;}});
    task.addEventListener('change',()=>{checkOptions.hidden=task.value!=='missing';importScope.hidden=task.value!=='import';render();});
    checkYear.addEventListener('change',render);
    checkCampus.addEventListener('change',render);
    coverage.addEventListener('change',()=>{yearLabel.hidden=coverage.value!=='year';render();});
    coverageYear.addEventListener('change',render);
    details.addEventListener('toggle',()=>{if(details.open)render();});
    return {refresh:render};
  }
  O.scopusReview={mount, parseCSV, compare, compareWebsiteToCsv, scopeMissing, excludeMatches, selectedDraft, mergedVolume, mergeAuthors};
})();
