/* Keep number and affiliation columns aligned as sections and records are rendered. */
(function () {
  'use strict';

  const number = '[+−–-]?(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?';
  const numeric = new RegExp('^\\(?\\s*(?:[₱$€£¥]|PHP|USD)?\\s*' + number +
    '(?:\\s*(?:%|pp|percentage points?))?\\s*\\)?$', 'i');
  const empty = /^(?:[—–-]|N\/?A|Not reported)?$/i;
  const affiliationHeading = /^(?:colleges?(?:\s*\/\s*(?:institutes?|domains?))?|departments?(?:\s*\/\s*laborator(?:y|ies))?|institutes?)$/i;
  const valueSelector = 'strong, b, span, dd, output, .value, .kpi-cell-value, .kpi-manage-value, .lic-count, .lic-rate, .lic-top-chart-count, .hp-stat-n';
  const roots = new Set();
  const tables = new Set();
  let frame = 0;

  function text(element) {
    return element.textContent.replace(/\s+/g, ' ').trim();
  }

  function isNumber(element) {
    return !element.querySelector('input, select, textarea, button, table') && numeric.test(text(element));
  }

  function alignTable(table) {
    // Resolve merged cells before inferring a column's type.
    const grid = [];
    const columns = [];
    const headers = [];
    [...table.rows].forEach((row, rowIndex) => {
      grid[rowIndex] ||= [];
      let column = 0;
      [...row.cells].forEach(cell => {
        while (grid[rowIndex][column]) column++;
        const rowSpan = cell.rowSpan || row.parentElement.rows.length - row.sectionRowIndex;
        for (let y = rowIndex; y < rowIndex + rowSpan; y++) {
          grid[y] ||= [];
          for (let x = column; x < column + cell.colSpan; x++) grid[y][x] = cell;
        }
        cell.classList.toggle('ome-numeric', isNumber(cell));
        cell.classList.remove('ome-numeric-column');
        cell.classList.remove('ome-affiliation');
        if (cell.colSpan === 1) {
          if (row.parentElement === table.tHead) headers.push([cell, column]);
          else {
            columns[column] ||= new Set();
            columns[column].add(cell);
          }
        }
        column += cell.colSpan;
      });
    });
    const numericColumns = columns.map(cells => {
      const values = [...cells].filter(cell => !empty.test(text(cell)));
      return values.length > 0 && values.every(isNumber);
    });
    headers.forEach(([cell, column]) => cell.classList.toggle('ome-numeric-column', Boolean(numericColumns[column])));
    headers.forEach(([cell, column]) => {
      const label = text(cell).replace(/[↕▲▼↑↓]/g, '').trim();
      if (!cell.hasAttribute('data-ome-affiliation') && !affiliationHeading.test(label)) return;
      cell.classList.add('ome-affiliation');
      columns[column]?.forEach(value => value.classList.add('ome-affiliation'));
    });
    columns.forEach((cells, column) => {
      if (numericColumns[column]) cells.forEach(cell => cell.classList.add('ome-numeric'));
    });
  }

  function scan(root) {
    if (!root.isConnected) return;
    if (root.matches?.(valueSelector)) root.classList.toggle('ome-numeric', isNumber(root));
    root.querySelectorAll(valueSelector).forEach(value => value.classList.toggle('ome-numeric', isNumber(value)));
    if (root.matches?.('table')) tables.add(root);
    root.querySelectorAll('table').forEach(table => tables.add(table));
  }

  function update() {
    frame = 0;
    roots.forEach(scan);
    roots.clear();
    tables.forEach(table => { if (table.isConnected) alignTable(table); });
    tables.clear();
  }

  const observer = new MutationObserver(changes => {
    changes.forEach(change => {
      const element = change.target.nodeType === Node.ELEMENT_NODE ? change.target : change.target.parentElement;
      if (!element || element.closest('script, style')) return;
      const table = element.closest('table');
      if (table) tables.add(table);
      const value = element.closest(valueSelector);
      if (value) roots.add(value);
      change.addedNodes.forEach(node => { if (node.nodeType === Node.ELEMENT_NODE) roots.add(node); });
    });
    if (!frame && (roots.size || tables.size)) frame = requestAnimationFrame(update);
  });
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  roots.add(document.body);
  update();
})();
