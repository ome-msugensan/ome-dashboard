/* Printable reports: CSS report, office-level summary, period-to-period comparison. */
(function () {
  'use strict';
  const O = window.OME;
  const { Store, SQD, THEMES, summarize, band, groupBy, filterRows, periodsOf, periodLabel, commentsWithThemes, fmt, esc, toCSV, downloadText } = O;

  const sel = { kind: 'css', period: '', office: '', compare: '' };
  let lastTable = null; // rows for "Download CSV"

  function render(el) {
    const all = Store.all();
    const pt = Store.settings.periodType;
    const periods = periodsOf(all, pt);
    const offices = [...new Set(all.map(r => r.office))].sort();
    if (!['css', 'office', 'compare'].includes(sel.kind)) sel.kind = 'css';
    if (!periods.includes(sel.period)) sel.period = '';
    if (!periods.includes(sel.compare)) sel.compare = '';
    if (!offices.includes(sel.office)) sel.office = '';
    if (sel.kind === 'compare' && !sel.compare && periods.length > 1) { sel.period = periods[periods.length - 1]; sel.compare = periods[periods.length - 2]; }

    el.innerHTML = `
      <div class="section-head no-print"><div><h2>Reports</h2><p class="muted">Generate a report, then print it or save it as PDF.</p></div></div>
      <div class="ome-filter-panel no-print"><div class="ome-filter-fields">
        <label>Report<select id="rKind">
          <option value="css">Client Satisfaction Survey (CSS) report</option>
          <option value="office">Office-level summary</option>
          <option value="compare">Period-to-period comparison</option></select></label>
        <label>${sel.kind === 'compare' ? 'Current period' : 'Period'}<select id="rPeriod">${sel.kind === 'compare' ? '' : '<option value="">All periods</option>'}${periods.map(p => `<option value="${p}">${periodLabel(p)}</option>`).join('')}</select></label>
        ${sel.kind === 'compare' ? `<label>Compare with<select id="rCompare">${periods.map(p => `<option value="${p}">${periodLabel(p)}</option>`).join('')}</select></label>` : ''}
        <label>Office<select id="rOffice">${sel.kind === 'office' ? '' : '<option value="">All offices (university-wide)</option>'}${offices.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>
        </div><div class="ome-filter-actions"><button class="btn subtle" id="rCsv">Download CSV</button><button class="btn" id="rPrint">Print / Save as PDF</button></div>
      </div>
      <div id="doc" style="margin-top:16px"></div>`;

    const $ = id => el.querySelector('#' + id);
    $('rKind').value = sel.kind;
    if (sel.kind === 'office' && !sel.office) sel.office = offices[0];
    $('rPeriod').value = sel.period; $('rOffice').value = sel.office;
    if ($('rCompare')) $('rCompare').value = sel.compare;
    el.querySelectorAll('select').forEach(s => s.addEventListener('change', () => {
      const kindChanged = sel.kind !== $('rKind').value;
      sel.kind = $('rKind').value; sel.period = $('rPeriod').value; sel.office = $('rOffice').value;
      sel.compare = $('rCompare') ? $('rCompare').value : '';
      if (kindChanged) { sel.period = ''; sel.compare = ''; if (sel.kind !== 'office') sel.office = ''; }
      render(el);
    }));
    O.writeFilters({ ...sel, kind: sel.kind === 'css' ? '' : sel.kind });
    $('rPrint').onclick = () => window.print();
    $('rCsv').onclick = () => lastTable && downloadText(`css-${sel.kind}-${sel.period || 'all'}.csv`, toCSV(lastTable));

    lastTable = null;
    const doc = $('doc');
    if (sel.kind === 'compare') doc.innerHTML = compareReport(all, pt);
    else doc.innerHTML = cssReport(all, sel.kind === 'office');
    $('rCsv').disabled = !lastTable;
  }

  function sqdTable(s) {
    const head = ['Statement', 'SA (5)', 'A (4)', 'N (3)', 'D (2)', 'SD (1)', 'N/A', 'Responses', 'Weighted Mean', 'Score %'];
    const body = SQD.map((q, i) => { const it = s.items[i]; return [`${q.code} – ${q.en}`, it.counts[5], it.counts[4], it.counts[3], it.counts[2], it.counts[1], it.counts[0], it.n, fmt.score(it.mean), fmt.pct(it.pct)]; });
    lastTable = [head].concat(body).concat([['Overall (SQD1–SQD10)', '', '', '', '', '', '', '', fmt.score(s.mean), fmt.pct(s.css)]]);
    return `<div class="table-wrap"><table><thead><tr>${head.map((h, i) => `<th class="${i ? 'num' : ''}">${h}</th>`).join('')}</tr></thead><tbody>
      ${body.map(r => `<tr>${r.map((v, i) => `<td class="${i ? 'num' : ''}">${i ? v : esc(v)}</td>`).join('')}</tr>`).join('')}
      <tr class="total"><td>Overall (SQD1–SQD10)</td><td colspan="7"></td><td class="num">${fmt.score(s.mean)}</td><td class="num">${fmt.pct(s.css)}</td></tr></tbody></table></div>`;
  }

  function countTable(title, values) {
    const total = values.reduce((a, v) => a + v[1], 0);
    return `<table><thead><tr><th>${title}</th><th class="num">Count</th><th class="num">%</th></tr></thead><tbody>
      ${values.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="num">${n}</td><td class="num">${(total ? n / total * 100 : 0).toFixed(1)}%</td></tr>`).join('')}
      <tr class="total"><td>Total</td><td class="num">${total}</td><td class="num">${total ? '100%' : '–'}</td></tr></tbody></table>`;
  }

  function tally(rows, fn) {
    return [...groupBy(rows, fn)].sort((a, b) => b[1].length - a[1].length).map(([k, v]) => [k || 'Not specified', v.length]);
  }

  function findingsFor(office, period) {
    return Store.findings().filter(f => (!f.office || !office || f.office === office) && (!f.period || !period || f.period === period));
  }

  function documentPage(title, subtitle, body) {
    return `<article class="report-doc survey-paper">
      <img class="survey-letterhead" src="img/css-report-header.svg" width="1539" height="300" alt="Mindanao State University – General Santos, Office of Monitoring and Evaluation">
      <h2>${title}</h2><p class="survey-subtitle">${subtitle}</p>
      ${body}
      <img class="survey-letterfoot" src="img/css-report-footer.svg" width="1539" height="216" alt="Office of Monitoring and Evaluation. ome@msugensan.edu.ph. Mobile 0968 894 6268. 2nd Floor, Y Building, Mindanao State University – General Santos, Fatima, General Santos City, 9500, Philippines.">
    </article>`;
  }

  function signatories() {
    return `<div class="survey-signatures">
      <div><em>Prepared by:</em><b>RUBY JANE U. FACURIB</b>Administrative Aide VI<br>Office of Monitoring and Evaluation</div>
      <div><em>Approved by:</em><b>PROF. RANDY P. ASTURIAS, D.Engg</b>Vice Chancellor for Planning and Development</div>
      <div><em>Reviewed &amp; Noted by:</em><b>JYPZIE M. CATEDRILLA, DIT</b>Director<br>Office of Monitoring and Evaluation</div>
    </div>`;
  }

  function overallFindings(s, rated, comments) {
    const paragraphs = [];
    const target = Number(Store.settings.target);
    if (s.mean == null) {
      paragraphs.push('No applicable ratings were recorded for the ten service dimensions, so an overall service score could not be calculated.');
    } else {
      let summary = `Across the rated service dimensions, the weighted mean was <b>${fmt.score(s.mean)} out of 5</b>, equivalent to <b>${fmt.pct(s.css)}</b>. This falls in the <b>${esc(band(s.css).label)}</b> range.`;
      if (Number.isFinite(target)) {
        const gap = +(Number(s.css.toFixed(1)) - Number(target.toFixed(1))).toFixed(1);
        summary += gap === 0 ? ` At one decimal place, the score matched the reporting target of ${fmt.pct(target)}.`
          : ` The score was ${Math.abs(gap).toFixed(1)} percentage ${Math.abs(gap) === 1 ? 'point' : 'points'} ${gap > 0 ? 'above' : 'below'} the reporting target of ${fmt.pct(target)}.`;
      }
      paragraphs.push(summary);
    }
    const { counts, n } = s.items[0];
    if (n) {
      paragraphs.push(`When asked directly whether they were satisfied with the service (SQD0), <b>${fmt.num(counts[4] + counts[5])} of ${fmt.num(n)}</b> respondents agreed or strongly agreed (${fmt.pct(s.satisfiedPct)}). Of those who answered this question, ${fmt.num(counts[3])} selected neutral and ${fmt.num(counts[1] + counts[2])} disagreed or strongly disagreed.`);
    } else {
      paragraphs.push('No respondent gave an applicable rating to the overall satisfaction statement (SQD0).');
    }
    if (rated.length) {
      const highest = rated[rated.length - 1].score;
      const lowest = rated[0].score;
      const labelsAt = score => new Intl.ListFormat('en').format(rated.filter(r => r.score === score).map(r => '“' + esc(r.short) + '”'));
      if (rated.length === 1) paragraphs.push(`Only ${labelsAt(lowest)} had applicable ratings, with a mean of ${fmt.score(lowest)}.`);
      else if (highest === lowest) paragraphs.push(`All ${rated.length} rated dimensions had the same mean of ${fmt.score(lowest)} at the precision shown. The ratings give each of these areas equal standing for this period.`);
      else paragraphs.push(`Respondents gave their highest average rating to ${labelsAt(highest)} (${fmt.score(highest)} out of 5). The lowest average was ${fmt.score(lowest)} for ${labelsAt(lowest)}. The difference between the highest and lowest means was ${fmt.score(highest - lowest)} points on the five-point scale.`);
    }
    if (comments.length) {
      const topics = THEMES.map(t => ({ label: t.label, count: comments.filter(c => c.themes.includes(t.id)).length }))
        .filter(t => t.count).sort((a, b) => b.count - a.count);
      paragraphs.push(`Written feedback accompanied ${fmt.num(comments.length)} of ${fmt.num(s.n)} survey responses.${topics.length ? ' Topics identified in the comments included ' + new Intl.ListFormat('en').format(topics.map(t => esc(t.label.toLowerCase()) + ' (' + fmt.num(t.count) + ')')) + '.' : ''} These observations describe the respondents who chose to comment.`);
    }
    return paragraphs.map(text => `<p>${text}</p>`).join('');
  }

  function officeFollowUp(rated) {
    if (!rated.length) return '<p>Check whether the service questions applied to the transactions covered and whether clients could record their ratings. Obtain applicable responses before choosing priorities from the scores.</p>';
    if (rated.length > 1 && rated[0].score === rated[rated.length - 1].score) {
      return '<p>Because the rated dimensions share the same mean, use specific client feedback and a review of recent transactions to choose where to focus. In the next report, check whether any dimension begins to diverge.</p>';
    }
    const actions = {
      SQD1: 'Time a sample of transactions from arrival to completion and identify the step where clients wait longest.',
      SQD2: 'Compare the steps staff follow with the published requirements and clarify any differences.',
      SQD3: 'Walk through a common transaction with a first-time client and record which steps need a clearer explanation.',
      SQD4: 'Ask a first-time client to locate the requirements, office hours and contact details using the office’s usual information channels. Update any instructions the client cannot readily find.',
      SQD5: 'Review transactions that carry a fee. Check whether clients can see the amount, its basis and what the payment covers before they pay.',
      SQD6: 'Review how the office handles queue order, priority clients and exceptions, and check that staff explain those rules consistently.',
      SQD7: 'Ask clients which parts of their interaction with staff felt helpful and where they needed more guidance. Use their examples in a staff briefing.',
      SQD8: 'Review a sample of completed and unfulfilled requests. Check whether clients received the service or a clear explanation of the decision and their next step.',
      SQD9: 'Inspect the facilities clients use during a typical transaction and ask which equipment or spaces, if any, made the service difficult to use.',
      SQD10: 'Walk through client areas during service hours and check the cleaning and maintenance log against what staff observe.'
    };
    const priorities = rated.filter(item => item.score === rated[0].score);
    return `<p>${rated.length === 1 ? 'One dimension had applicable ratings.' : 'The following checks address the lowest-rated items for this selection.'} Use the review to decide whether a change is needed.</p>
      <ul>${priorities.map(item => `<li><b>${esc(item.short)} (${fmt.score(item.score)}/5).</b> ${actions[item.code]}</li>`).join('')}</ul>
      <p>Record what the review finds and any change made. In the next comparable reporting period, compare the same items and their response counts, and review new comments for evidence of improvement or continuing difficulty.</p>`;
  }

  function recommendations(comments) {
    // Keep the respondent's proposal, including the detail that distinguishes it from other requests.
    const request = /\b(please|should|could you|would (?:like|help|be better)|wish|suggest(?:ion|ions|ed)?|recommend(?:ation|ations|ed)?|hopefully|need(?:s)? (?:to|more|additional)|sana|dapat|paki\w*|dagdagan|magdagdag|ayusin|pagbutihin|mas marami|more (?:chairs|staff|seats|equipment|space)|long (?:wait|queues?)|too (?:slow|long))\b|^(?:add|provide|improve|increase|reduce|install|repair|extend|simplify|maintain|offer|ensure|update|make|hire)\b/i;
    const noRequest = /\b(?:no|without|wala(?:ng)?)\s+(?:(?:other|further|more|additional|any|akong)\s+)*(?:suggestions?|recommendations?|comments?)\b|\b(?:nothing|no need) to (?:add|improve|change)\b/gi;
    const proposals = new Map();
    for (const { r } of comments) {
      const seen = new Set();
      for (const sentence of r.comment.trim().split(/(?<=[.!?])\s+|[\r\n]+/)) {
        const excerpt = sentence.trim();
        const candidate = excerpt.replace(noRequest, '').trim();
        if (!request.test(candidate) || /\brecommend (?:this|the) (?:office|service) to\b/i.test(candidate)) continue;
        const key = excerpt.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const entry = proposals.get(key) || { excerpt, count: 0 };
        entry.count++;
        proposals.set(key, entry);
      }
    }
    const selected = [...proposals.values()].sort((a, b) => b.count - a.count).slice(0, 6);
    if (!selected.length) return `<p>${comments.length ? 'No specific suggestions were identified in the comments for this selection.' : 'No respondent comments were recorded for this selection.'} In the next survey, invite clients to identify one part of the transaction that worked well and one change that would have helped them.</p>`;
    return `<p>Respondents raised the following requests or concerns in their own words. Review each one with the staff responsible for the service, check what can be addressed, and record the action taken. Repeated suggestions appear once.</p>
      <ul>${selected.map(({ excerpt, count }) => `<li>“${esc(excerpt)}”${count > 1 ? ` (${fmt.num(count)} responses)` : ''}</li>`).join('')}</ul>`;
  }

  function cssReport(all, officeLevel) {
    const rows = filterRows(all, { period: sel.period, office: sel.office });
    const scope = sel.office || 'Mindanao State University – General Santos';
    const title = `${esc(scope)}<br>${officeLevel ? 'Office-Level Client Satisfaction Summary' : 'Client Satisfaction Survey Report'}`;
    if (!rows.length) return documentPage(title, esc(periodLabel(sel.period) || 'All periods'), '<p>No responses for this selection.</p>');
    const s = summarize(rows);
    const dates = rows.map(r => r.date).sort();
    const dateText = date => new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const coverage = [...new Set([dates[0], dates[dates.length - 1]])].map(dateText).join(' to ');
    const scale = Store.settings.bands;
    const cm = commentsWithThemes(rows);
    const ccList = (key, list) => list.map((label, i) => [label, rows.filter(r => r[key] === i).length]);
    const unitLabel = officeLevel ? (Store.unitKind(sel.office) === 'department' ? 'Department' : 'Office') : 'Domain Office';
    const breakdown = [...groupBy(rows, r => officeLevel ? (r.unit || 'Not specified') : r.office)]
      .map(([name, group]) => ({ name, ...summarize(group) })).sort((a, b) => b.n - a.n);
    const rated = SQD.slice(1).flatMap((q, i) => {
      const item = s.items[i + 1];
      return item.n ? [{ ...q, score: Number(fmt.score(item.mean)) }] : [];
    }).sort((a, b) => a.score - b.score);
    const findings = findingsFor(sel.office, sel.period);
    return documentPage(title, esc(sel.period ? periodLabel(sel.period) : coverage), `
      <h3>1. Introduction</h3>
      <p>The Client Satisfaction Survey assesses the quality of services provided to clients of ${esc(scope)}. Respondents evaluated their experience, including the time spent on a transaction, the clarity of requirements, staff courtesy and the adequacy of facilities.</p>
      <p>The results identify areas where service delivery can be maintained or improved and may guide decisions on service enhancement and resource allocation.</p>
      <h3>2. Methodology</h3>
      <p>A structured questionnaire was used to collect responses about the service experience. This report covers ${fmt.num(s.n)} ${s.n === 1 ? 'response' : 'responses'} recorded ${dates[0] === dates[dates.length - 1] ? 'on' : 'from'} ${esc(coverage)}. Clients rated each statement from 1 (Strongly Disagree) to 5 (Strongly Agree) or selected Not Applicable.</p>
      <p>The weighted mean divides the sum of ratings by the number of valid ratings. The overall score combines ratings for SQD1–SQD10 and expresses the mean as a percentage of five. Not Applicable responses are excluded. SQD0 measures overall satisfaction separately.</p>
      <table><thead><tr><th>Minimum ${scale.every(b => b.min <= 5) ? 'Weighted Mean' : 'Score (%)'}</th><th>Interpretation</th></tr></thead><tbody>
      ${scale.map(b => `<tr><td class="num">${fmt.score(b.min)}</td><td>${esc(b.label)}</td></tr>`).join('')}</tbody></table>
      <h3>3. Results and Discussion</h3>
      <h4>3.1 Respondent Profile</h4>${countTable('Client Type', tally(rows, r => r.type))}${countTable('Gender', tally(rows, r => r.gender))}
      <h4>3.2 Citizen’s Charter</h4>${countTable('CC1 – Awareness', ccList('cc1', Store.lists.cc1))}${countTable('CC2 – Visibility', ccList('cc2', Store.lists.cc2))}${countTable('CC3 – Helpfulness', ccList('cc3', Store.lists.cc3))}
      <h4>3.3 Service Quality Dimensions</h4><p>SA = Strongly Agree, A = Agree, N = Neutral, D = Disagree, SD = Strongly Disagree, N/A = Not Applicable.</p>${sqdTable(s)}
      <h4>3.4 Results by ${unitLabel}</h4>
      <table><thead><tr><th>${unitLabel}</th><th>Responses</th><th>Weighted Mean</th><th>Score %</th><th>Rating</th></tr></thead><tbody>
      ${breakdown.map(r => `<tr><td>${esc(r.name)}</td><td class="num">${fmt.num(r.n)}</td><td class="num">${fmt.score(r.mean)}</td><td class="num">${fmt.pct(r.css)}</td><td>${esc(band(r.css).label)}</td></tr>`).join('')}</tbody></table>
      <h3>4. Overall Findings</h3>
      ${overallFindings(s, rated, cm)}
      ${findings.map(f => `<h4>${esc(f.title)}</h4><p>${esc(f.office || 'All offices')} · ${esc(f.period ? periodLabel(f.period) : 'All periods')}</p><p class="survey-notes">${esc(f.findings)}</p>${f.actions ? `<p class="survey-notes"><b>Office action plan:</b> ${esc(f.actions)}</p>` : ''}${f.fileName ? `<p>Attachment: ${f.hasAttachment ? `<a href="/api.php?action=finding-file&amp;id=${encodeURIComponent(f.id)}">${esc(f.fileName)}</a>` : esc(f.fileName)}</p>` : ''}`).join('')}
      <h3>5. Recommendations</h3>
      <h4>Respondent Feedback</h4>${recommendations(cm)}
      <h4>Recommended Office Follow-Up</h4>${officeFollowUp(rated)}
      ${signatories()}`);
  }
  function compareReport(all, pt) {
    const a = filterRows(all, { period: sel.compare, office: sel.office });
    const b = filterRows(all, { period: sel.period, office: sel.office });
    const sa = summarize(a), sb = summarize(b);
    const scope = sel.office || 'All offices (university-wide)';
    const head = ['Measure', periodLabel(sel.compare), periodLabel(sel.period), 'Change (pts)'];
    const lines = [['Responses', sa.n, sb.n, ''], ['Overall CSS score', sa.css, sb.css, 'd'], ['Satisfied clients (SQD0)', sa.satisfiedPct, sb.satisfiedPct, 'd']]
      .concat(SQD.map((q, i) => [`${q.code} ${q.short}`, sa.items[i].pct, sb.items[i].pct, 'd']));
    lastTable = [head].concat(lines.map(l => [l[0], l[1] == null ? '' : (+l[1]).toFixed(1), l[2] == null ? '' : (+l[2]).toFixed(1), l[3] && l[1] != null && l[2] != null ? (l[2] - l[1]).toFixed(1) : '']));
    const offices = [...new Set(a.concat(b).map(r => r.office))].sort().map(o => {
      const x = summarize(a.filter(r => r.office === o)), y = summarize(b.filter(r => r.office === o));
      return { o, x, y };
    });
    return documentPage('Period-to-Period Comparison', `${esc(scope)} · ${periodLabel(sel.compare)} vs ${periodLabel(sel.period)}`, `
      <h3>I. Key Measures</h3>
      <table><thead><tr>${head.map((h, i) => `<th class="${i ? 'num' : ''}">${h}</th>`).join('')}</tr></thead><tbody>
      ${lines.map(l => `<tr><td>${esc(l[0])}</td><td class="num">${l[3] ? fmt.pct(l[1]) : fmt.num(l[1])}</td><td class="num">${l[3] ? fmt.pct(l[2]) : fmt.num(l[2])}</td><td class="num">${l[3] && l[1] != null && l[2] != null ? O.delta(l[2] - l[1]) : '–'}</td></tr>`).join('')}</tbody></table>
      ${(sa.n < 30 || sb.n < 30) ? '<p class="small muted">One of the periods has fewer than 30 responses, so changes may not be meaningful.</p>' : ''}
      ${sel.office ? '' : `<h3>II. Offices</h3><table><thead><tr><th>Office</th><th class="num">n (${periodLabel(sel.compare)})</th><th class="num">CSS %</th><th class="num">n (${periodLabel(sel.period)})</th><th class="num">CSS %</th><th class="num">Change</th></tr></thead><tbody>
      ${offices.map(r => `<tr><td>${esc(r.o)}</td><td class="num">${r.x.n}</td><td class="num">${fmt.pct(r.x.css)}</td><td class="num">${r.y.n}</td><td class="num">${fmt.pct(r.y.css)}</td><td class="num">${r.x.css != null && r.y.css != null ? O.delta(r.y.css - r.x.css) : '–'}</td></tr>`).join('')}</tbody></table>`}
      <p class="small muted" style="margin-top:24px">Generated ${new Date().toLocaleString()}</p>
    `);
  }

  O.views = O.views || {};
  O.views.reports = root => { Object.assign(sel, O.readFilters({ kind: 'css', period: '', office: '', compare: '' })); render(root); };
})();
