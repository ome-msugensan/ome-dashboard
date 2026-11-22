(function () {
  'use strict';

  function moreFilters(fields, open = false) {
    return `<details class="ome-more-filters" ${open ? 'open' : ''}><summary>More filters</summary><div class="ome-filter-fields">${fields}</div></details>`;
  }

  function context(count, filters = []) {
    const { esc } = window.OME;
    return `<div class="ome-filter-context" role="status"><strong>${esc(count)}</strong>${filters.filter(Boolean).map(value => `<span>${esc(value)}</span>`).join('')}</div>`;
  }

  const pending = new Map();
  const summaries = new WeakMap();
  const marked = new WeakSet();
  let nextId = 0;

  function unmark(field) {
    if (!marked.has(field)) return;
    field.removeAttribute('aria-invalid');
    marked.delete(field);
  }

  function cleanup(form) {
    const state = summaries.get(form);
    if (!state) return;
    state.fields.forEach(unmark);
    state.summary.remove();
    summaries.delete(form);
  }

  function updateSummary(state) {
    const list = state.summary.querySelector('ul');
    const errors = state.fields.filter(field => field.isConnected && !field.validity.valid);
    state.fields.forEach(field => { if (!errors.includes(field)) unmark(field); });
    state.fields = errors;
    list.replaceChildren(...errors.map(field => {
      if (!field.id) field.id = `ome-invalid-${++nextId}`;
      if (!field.hasAttribute('aria-invalid')) {
        field.setAttribute('aria-invalid', 'true');
        marked.add(field);
      }
      const label = field.labels?.[0]?.firstChild?.textContent?.trim() || field.getAttribute('aria-label') || 'Field';
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = '#' + encodeURIComponent(field.id);
      link.textContent = `${label.replace(/\s*\*$/, '')} — ${field.validationMessage}`;
      link.addEventListener('click', event => {
        event.preventDefault();
        for (let parent = field.parentElement; parent; parent = parent.parentElement) {
          if (parent instanceof HTMLDetailsElement) parent.open = true;
        }
        field.focus({ preventScroll: true });
        field.scrollIntoView({ block: 'nearest' });
      });
      item.append(link);
      return item;
    }));
    state.summary.hidden = !errors.length;
  }

  function showInvalidForms() {
    for (const [form, fields] of pending) {
      cleanup(form);
      if (!form.isConnected) continue;
      const summary = document.createElement('section');
      summary.className = 'ome-editor-errors';
      summary.tabIndex = -1;
      summary.setAttribute('aria-label', 'Fields to check');
      summary.innerHTML = '<h3>Check these fields</h3><ul></ul>';
      const body = form.querySelector('.infra-fields, .lic-modal-body, .kpi-dialog-body, #ter-edit-fields, .directory-dialog-body');
      if (body) body.prepend(summary);
      else {
        const header = form.querySelector(':scope > :is(header, .pub-dialog-head, .ter-dialog-head)');
        if (header) header.after(summary);
        else form.prepend(summary);
      }
      const state = { summary, fields };
      summaries.set(form, state);
      updateSummary(state);
      if (!summary.hidden) {
        summary.focus({ preventScroll: true });
        summary.scrollIntoView({ block: 'nearest' });
      }
    }
    pending.clear();
  }

  document.addEventListener('invalid', event => {
    const field = event.target;
    const form = field.form;
    if (!form?.matches('[data-editor-form]')) return;
    event.preventDefault();
    if (!pending.size) setTimeout(showInvalidForms, 0);
    if (!pending.has(form)) pending.set(form, []);
    const fields = pending.get(form);
    if (!fields.includes(field)) fields.push(field);
  }, true);

  document.addEventListener('input', event => {
    const state = summaries.get(event.target.form);
    if (state?.fields.includes(event.target) && event.target.validity.valid) updateSummary(state);
  });
  document.addEventListener('close', event => {
    if (event.target instanceof HTMLDialogElement) event.target.querySelectorAll('[data-editor-form]').forEach(cleanup);
  }, true);
  document.addEventListener('submit', event => cleanup(event.target), true);

  window.OMEUI = { moreFilters, context };
})();
