/* DPCR import and export using the approved Word template. */
(function () {
  'use strict';
  const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const W = name => ns + '|' + name;
  const children = (el, name) => [...el.children].filter(child => child.namespaceURI === ns && child.localName === name);
  const first = (el, name) => children(el, name)[0];
  const text = el => {
    let result = '';
    const visit = node => {
      if (node.nodeType !== 1) return;
      if (node.namespaceURI === ns) {
        if (node.localName === 'txbxContent') return;
        if (node.localName === 't') { result += node.textContent; return; }
        if (node.localName === 'tab') { result += '\t'; return; }
        if (node.localName === 'br' || node.localName === 'cr') { result += '\n'; return; }
      }
      for (const child of node.children) visit(child);
    };
    visit(el);
    return result.trim();
  };
  const paragraphs = cell => children(cell, 'p');
  const cellText = cell => paragraphs(cell).map(text).filter(Boolean).join('\n');
  const rowCells = row => children(row, 'tc');
  const placeholder = value => !value || /^[_\s]+$/.test(value) ? '' : value.trim();
  const rowFields = ['output','indicator','budget','accountable','actual','q','e','t','a','remarks'];

  async function loadZip(file) {
    if (!window.JSZip) {
      await new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src='vendor/jszip/jszip.min.js';
        script.onload=resolve;script.onerror=()=>reject(Error('The Word file reader could not be loaded.'));
        document.head.append(script);
      });
    }
    if (file.size > 5 * 1024 * 1024) throw Error('Choose a Word document smaller than 5 MB.');
    let zip;try {zip=await JSZip.loadAsync(await file.arrayBuffer());}catch(_){throw Error('Choose a readable .docx file.');}
    const entry=zip.file('word/document.xml');
    if (!entry || entry._data?.uncompressedSize > 8 * 1024 * 1024) throw Error('This Word document is not supported.');
    const xml=new DOMParser().parseFromString(await entry.async('string'),'application/xml');
    if (xml.querySelector('parsererror')) throw Error('The Word document could not be read.');
    return {zip,xml};
  }
  function structure(xml) {
    const body=xml.getElementsByTagNameNS(ns,'body')[0];
    const tables=children(body,'tbl');
    if (tables.length!==3) throw Error('This document does not match the supplied DPCR template.');
    const rows=children(tables[1],'tr');
    if (rows.length<4 || !text(rows[0]).includes('MAJOR FINAL OUTPUTS') || !text(rows[0]).includes('SUCCESS INDICATOR') || !text(tables[2]).includes('Final Rating by')) throw Error('This document does not match the supplied DPCR template.');
    return {body,tables,rows};
  }
  function findRow(rows, label) {return rows.find(row=>text(row).replace(/\s+/g,' ').includes(label));}
  function paragraphText(el) {return [...el.getElementsByTagNameNS(ns,'p')].map(text).filter(Boolean);}
  async function read(file) {
    const {xml}=await loadZip(file), {body,tables,rows}=structure(xml);
    const bodyParagraphs=children(body,'p');
    const declaration=bodyParagraphs.find(p=>text(p).startsWith('I, '));
    const statement=declaration && text(declaration).match(/^I,\s*(.+?),\s*of the\s+(.+?)\s+commit to deliver[\s\S]*?for the period\s+(.+?),\s+to\s+(.+?)\./i);
    if (!statement) throw Error('The DPCR declaration could not be recognized. Use the supplied template or the matching sample.');
    const signature=bodyParagraphs.find(p=>text(p).includes('Ratee'));
    const signed=signature ? text(signature).replace(/\s*Ratee\s*$/,'').trim() : '';
    const review=rowCells(children(tables[0],'tr')[0]);
    const ending=children(tables[2],'tr');
    if (ending.length<5 || review.length<4) throw Error('The DPCR signature section could not be read.');
    const signCells=rowCells(ending[3]);
    const supervisorLines=paragraphText(review[0]).filter(line=>!/^Reviewed by:/i.test(line));
    const summary=findRow(rows,'AVERAGE RATING'),final=findRow(rows,'FINAL AVERAGE RATING');
    const data={ratee:placeholder(statement[1]),office:placeholder(statement[2]),period_start:placeholder(statement[3]),period_end:placeholder(statement[4]),ratee_signature:placeholder(signed),supervisor:placeholder(supervisorLines.at(-1)||''),date:'',reviewed_date:'',approved_date:'',discussed_date:'',assessed_date:'',final_date:'',comments:cellText(rowCells(ending[1])[0]),average_rating:'',final_average_rating:'',rows:[]};
    const bodyDate=bodyParagraphs.find(p=>/^Date:/.test(text(p)));
    if(bodyDate)data.date=placeholder(text(bodyDate).replace(/^Date:\s*/,''));
    data.reviewed_date=placeholder(cellText(rowCells(children(tables[0],'tr')[1])[1]||review[1]));
    data.approved_date=placeholder(cellText(rowCells(children(tables[0],'tr')[1])[2]||review[3]));
    if(signCells.length>=6) [data.discussed_date,data.assessed_date,data.final_date]=[1,3,5].map(i=>placeholder(cellText(signCells[i])));
    if(summary)data.average_rating=cellText(rowCells(summary).at(-2)||rowCells(summary)[0]);
    if(final)data.final_average_rating=cellText(rowCells(final).at(-2)||rowCells(final)[0]);
    let priorOutput='';
    for (const row of rows.slice(2)) {
      if (row===summary||row===final) break;
      const cells=rowCells(row);if(cells.length!==10) throw Error('A performance row has an unsupported merged layout.');
      const entry=Object.fromEntries(rowFields.map((name,i)=>[name,cellText(cells[i])]));
      const v=first(first(cells[0],'tcPr')||cells[0],'vMerge');
      if(v && v.getAttributeNS(ns,'val') !== 'restart') entry.output=priorOutput;
      if(entry.output)priorOutput=entry.output;
      if (Object.values(entry).some(Boolean)) data.rows.push(entry);
    }
    return data;
  }
  function setText(node,value) {
    const texts=[...node.getElementsByTagNameNS(ns,'t')];
    if(!texts.length) {
      let p=first(node,'p');if(!p){p=node.ownerDocument.createElementNS(ns,'w:p');node.append(p);}
      const r=node.ownerDocument.createElementNS(ns,'w:r'),t=node.ownerDocument.createElementNS(ns,'w:t');
      r.append(t);p.append(r);texts.push(t);
    }
    texts[0].textContent=value||'';texts[0].setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    texts.slice(1).forEach(t=>{t.textContent=''});
  }
  function replaceExact(node,old,value) {
    const matches=[...node.getElementsByTagNameNS(ns,'t')].filter(t=>t.textContent===old);
    if(!matches.length)throw Error('The DPCR template field could not be found.');
    matches[0].textContent=value||old;
  }
  function fillCell(cell,value) {
    const ps=paragraphs(cell);
    ps.slice(1).forEach(p=>p.remove());
    let p=ps[0];if(!p){p=cell.ownerDocument.createElementNS(ns,'w:p');cell.append(p);}
    const segments=String(value||'').split('\n');
    setText(p,segments[0]);
    for(const segment of segments.slice(1)) {const copy=p.cloneNode(true);setText(copy,segment);cell.append(copy);}
  }
  async function download(record) {
    const response=await fetch('assets/dpcr-template.docx',{cache:'no-cache'});
    if(!response.ok)throw Error('The DPCR template could not be loaded. Check the uploaded website files.');
    const {zip,xml}=await loadZip(await response.blob()),{body,tables,rows}=structure(xml);
    const ps=children(body,'p'), declaration=ps.find(p=>text(p).startsWith('I, '));
    const parts=[...declaration.getElementsByTagNameNS(ns,'t')].filter(t=>/^_{10,}$/.test(t.textContent.trim()));
    if(parts.length!==4)throw Error('The DPCR declaration fields could not be found.');
    [record.ratee,record.office,record.period_start,record.period_end].forEach((value,i)=>{if(value)parts[i].textContent=value;});
    const signature=ps.find(p=>text(p).includes('Ratee'));replaceExact(signature,'________________________________',record.ratee_signature||record.ratee);
    const date=ps.find(p=>/^Date:/.test(text(p)));
    const dateText=[...date.getElementsByTagNameNS(ns,'t')].find(t=>t.textContent.includes('_____'));
    if(dateText && record.date)dateText.textContent='  '+record.date;
    const reviewRows=children(tables[0],'tr'),review=rowCells(reviewRows[0]);
    replaceExact(review[0],'________________________',record.supervisor);
    const reviewDates=rowCells(reviewRows[1]);if(reviewDates[1]&&record.reviewed_date)fillCell(reviewDates[1],record.reviewed_date);
    if(reviewDates[2]&&record.approved_date)fillCell(reviewDates[2],record.approved_date);
    const summary=findRow(rows,'AVERAGE RATING'),final=findRow(rows,'FINAL AVERAGE RATING');
    const template=rows[2];if(!summary||!final||rowCells(template).length!==10)throw Error('The DPCR performance table is invalid.');
    const entries=record.rows.length?record.rows:[{}];
    for(const entry of entries) {
      const clone=template.cloneNode(true),cells=rowCells(clone);
      cells.forEach((cell,i)=>fillCell(cell,entry[rowFields[i]]||''));
      tables[1].insertBefore(clone,summary);
    }
    for(const row of rows.slice(2)) {if(row===summary)break;row.remove();}
    if(record.average_rating)fillCell(rowCells(summary).at(-2),record.average_rating);
    if(record.final_average_rating)fillCell(rowCells(final).at(-2),record.final_average_rating);
    const ending=children(tables[2],'tr'),sign=rowCells(ending[3]);
    fillCell(rowCells(ending[1])[0],record.comments||'');
    replaceExact(sign[0],'________________________',record.ratee_signature||record.ratee);
    replaceExact(sign[2],'________________________',record.supervisor);
    [1,3,5].forEach((i,j)=>{const value=[record.discussed_date,record.assessed_date,record.final_date][j];if(value)fillCell(sign[i],value);});
    zip.file('word/document.xml',new XMLSerializer().serializeToString(xml));
    const blob=await zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});
    const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.href=url;a.download='DPCR-'+(record.office||'office').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,70)+'.docx';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  window.OME_DPCR_WORD={read,download};
})();
