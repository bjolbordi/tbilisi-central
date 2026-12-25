// The form drawn from the schema. One renderer serves every collection and
// every global: fields, tabs, text per language, lists of items, blocks,
// validation messages placed on the field they belong to.

import { h, clear, icon, btn, menu, add } from './dom.js';
import { t, L, errorText } from './i18n.js';
import { store } from './api.js';
import { hoursEditor, intervalsEditor, tagsInput, relationPicker, mediaPicker } from './widgets.js';
import { slugify } from '/shared/translit.js';
import { isBlank } from '/shared/fields.js';

const HALF = new Set(['select', 'date', 'number', 'boolean', 'email']);
const count = (s) => [...String(s ?? '')].length;

// ctx: { user, fullWrite, canEdit, locales, defaultLocale, view: { locale, compare }, refs, translation,
//        onChange(path), slugPrefix, slugSource(), today }
export function createForm({ def, data, ctx }) {
  const tabs = def.tabs && def.tabs.length ? def.tabs : null;
  const root = h('div');
  const tabsEl = tabs ? h('div', { class: 'tabs', role: 'tablist' }) : null;
  const panels = new Map();
  const rows = new Map();
  const visibility = [];
  let activeTab = tabs ? tabs[0].key : 'main';
  let lastErrors = [];

  const may = (field, locale, roles) => {
    if (!ctx.canEdit || field.readOnly) return false;
    if (roles && !roles.includes(ctx.user.role)) return false;
    if (ctx.fullWrite) return true;
    if (ctx.user.role === 'translator') {
      return !!field.localized && !!locale && locale !== ctx.defaultLocale && (ctx.user.locales || []).includes(locale);
    }
    return false;
  };
  const structural = (roles) => ctx.canEdit && ctx.fullWrite && (!roles || roles.includes(ctx.user.role));
  const changed = (path) => {
    const row = rows.get(path);
    if (row) row.setError(null);
    for (const v of visibility) v.el.hidden = !v.test();
    ctx.onChange(path);
  };
  const trState = (path, locale) => ctx.translation?.[locale]?.fields?.find((f) => f.path === path)?.status || null;

  // ------------------------------------------------------------ controls

  function textControl(field, getV, setV, path, editable, locale) {
    const multi = field.type === 'textarea';
    const counter = field.max ? h('span', { class: 'count' }) : null;
    const el = h(multi ? 'textarea' : 'input', {
      class: multi ? 'textarea' : 'input', value: getV() ?? '', disabled: !editable, lang: locale || null,
      type: multi ? null : 'text', rows: multi ? (field.max > 1000 ? 8 : 3) : null, spellcheck: multi,
      inputMode: field.type === 'url' ? 'url' : field.type === 'email' ? 'email' : null,
      placeholder: field.type === 'url' ? 'https://' : null,
    });
    const upd = () => {
      if (!counter) return;
      const n = count(el.value);
      counter.textContent = `${n}/${field.max}`;
      counter.classList.toggle('is-over', n > field.max);
    };
    const grow = () => { if (multi) { el.style.height = 'auto'; el.style.height = `${Math.min(el.scrollHeight + 2, 520)}px`; } };
    el.addEventListener('input', () => { setV(el.value); upd(); grow(); changed(path); });
    upd();
    if (multi) requestAnimationFrame(grow);
    return { el, counter };
  }

  function scalar(field, obj, path, roles) {
    const editable = may(field, null, roles);
    const name = field.name;
    const set = (v) => { obj[name] = v; changed(path); };
    switch (field.type) {
      case 'text': case 'textarea': case 'url': case 'email':
        return textControl(field, () => obj[name], (v) => { obj[name] = v; }, path, editable, null);
      case 'number':
        return { el: h('input', { class: 'input', type: 'number', value: obj[name] ?? '', disabled: !editable, min: field.min ?? null, max: field.max ?? null, step: 'any', onInput: (e) => set(e.target.value === '' ? null : Number(e.target.value)) }) };
      case 'date':
        return { el: h('input', { class: 'input', type: 'date', value: obj[name] || '', disabled: !editable, onInput: (e) => set(e.target.value || null) }) };
      case 'boolean':
        return { el: h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: !!obj[name], disabled: !editable, onChange: (e) => set(e.target.checked) }), h('span', { class: 'switch-track' }), h('span', { class: 'switch-label' }, L(field.label))), inlineLabel: true };
      case 'select': {
        const el = h('select', { class: 'select', disabled: !editable, onChange: (e) => set(e.target.value || null) },
          field.required && obj[name] ? null : h('option', { value: '' }, '·'),
          field.options.map((o) => h('option', { value: o.value, selected: obj[name] === o.value }, L(o.label))));
        return { el };
      }
      case 'multiselect': {
        const cur = new Set(obj[name] || []);
        return { el: h('div', { class: 'checks' }, field.options.map((o) => h('label', null,
          h('input', { type: 'checkbox', checked: cur.has(o.value), disabled: !editable, onChange: (e) => { if (e.target.checked) cur.add(o.value); else cur.delete(o.value); set(field.options.map((x) => x.value).filter((v) => cur.has(v))); } }), L(o.label)))) };
      }
      case 'slug': {
        const input = h('input', { class: 'input', type: 'text', value: obj[name] || '', disabled: !editable, spellcheck: false, autocapitalize: 'off',
          placeholder: (ctx.slugSource && slugify(ctx.slugSource())) || t('slugAuto'),
          onInput: (e) => set(e.target.value.trim() || null) });
        return { el: h('div', { class: 'slug-wrap' }, ctx.slugPrefix ? h('span', { class: 'slug-prefix', title: ctx.slugPrefix }, ctx.slugPrefix) : null, input), slugInput: input };
      }
      case 'tags':
        return { el: tagsInput({ value: obj[name], set, disabled: !editable }) };
      case 'relation':
        return { el: relationPicker({ collection: field.relationTo, value: obj[name], many: !!field.many, set, disabled: !editable, refs: ctx.refs }) };
      case 'media':
        return { el: mediaPicker({ value: obj[name], many: !!field.many, set, disabled: !editable, refs: ctx.refs }) };
      case 'weekly':
        return { el: hoursEditor({ value: obj[name], set, disabled: !editable, locale: ctx.view.locale }) };
      case 'intervals':
        obj[name] ||= [];
        return { el: intervalsEditor(obj[name], () => changed(path), !editable) };
      default:
        return { el: h('div', { class: 'muted' }, `(${field.type})`) };
    }
  }

  function localized(field, obj, path, roles) {
    obj[field.name] ||= {};
    const val = obj[field.name];
    const one = (loc) => {
      const editable = may(field, loc, roles);
      const c = textControl(field, () => val[loc], (v) => { val[loc] = v; }, path, editable, loc);
      const state = loc !== ctx.defaultLocale ? trState(path, loc) : null;
      const head = h('div', { class: 'row', style: { marginBottom: '6px' } },
        h('span', { class: `lang ${state ? `lang-${state}` : ''}` }, loc),
        state === 'outdated' ? h('span', { class: 'muted', style: { fontSize: '12px' } }, t('outdatedField')) : null,
        state === 'missing' ? h('span', { class: 'muted', style: { fontSize: '12px' } }, t('missingField')) : null,
        c.counter,
        editable && loc !== ctx.defaultLocale && isBlank(val[loc]) && !isBlank(val[ctx.defaultLocale]) && field.type !== 'textarea' && /^[\x20-\x7E]+$/.test(val[ctx.defaultLocale])
          ? btn(t('copyFromKa'), { small: true, kind: 'ghost', onClick: (e) => { val[loc] = val[ctx.defaultLocale]; c.el.value = val[loc]; c.el.dispatchEvent(new Event('input')); e.currentTarget.remove(); } }) : null);
      return h('div', { class: 'pair-col' }, head, c.el);
    };
    const cmp = ctx.view.compare && ctx.view.compare !== ctx.defaultLocale ? ctx.view.compare : null;
    if (cmp) return { el: h('div', { class: 'pair' }, one(ctx.defaultLocale), one(cmp)), wide: true };
    return { el: one(ctx.view.locale), wide: true };
  }

  // -------------------------------------------------------------- fields

  function fieldRow(field, obj, base, roles) {
    const path = base ? `${base}.${field.name}` : field.name;
    const r = field.roles || roles;
    if (field.type === 'group') return groupBox(field, obj, path, r);
    if (field.type === 'array' || field.type === 'blocks') return listBox(field, obj, path, r);

    const c = field.localized ? localized(field, obj, path, r) : scalar(field, obj, path, r);
    const errorEl = h('div', { class: 'field-error', hidden: true });
    const locked = !field.localized && !may(field, null, r) && ctx.canEdit;
    const el = h('div', { class: `field ${!c.wide && HALF.has(field.type) ? 'is-half' : ''}`, dataset: { path } },
      c.inlineLabel ? null : h('div', { class: 'field-label' }, h('span', null, L(field.label)), field.required ? h('span', { class: 'req', title: t('e.required') }, '*') : null,
        locked ? h('span', { class: 'field-lock', title: t('e.fieldForbidden') }, icon('lock', 13)) : null,
        !field.localized && c.counter ? c.counter : null),
      c.el,
      field.help ? h('div', { class: 'field-help' }, L(field.help)) : null,
      errorEl);
    rows.set(path, {
      el,
      setError: (msg) => {
        el.classList.toggle('has-error', !!msg);
        errorEl.hidden = !msg;
        clear(errorEl);
        if (msg) add(errorEl, icon('alert', 14), h('span', null, msg));
      },
    });
    if (field.showIf) {
      const test = () => obj[field.showIf.field] === field.showIf.equals;
      visibility.push({ el, test });
      el.hidden = !test();
    }
    return el;
  }

  function groupBox(field, obj, path, roles) {
    obj[field.name] ||= {};
    const inner = h('div', { class: 'form is-nested' });
    for (const f of field.fields) add(inner, fieldRow(f, obj[field.name], path, roles));
    const head = h('div', { class: 'group-head' }, h('span', { class: 'grow' }, L(field.label)));
    if (field.name === 'verification' && structural(roles)) {
      add(head, btn(t('markVerifiedToday'), { small: true, kind: 'dark', ic: 'shield', onClick: () => {
        obj[field.name].verified = true;
        obj[field.name].verifiedOn = ctx.today;
        ctx.onChange(`${path}.verified`);
        api.rerender();
      } }));
    }
    const el = h('div', { class: 'group', dataset: { path } }, head, h('div', { class: 'group-body' }, inner));
    return el;
  }

  function listBox(field, obj, path, roles) {
    obj[field.name] ||= [];
    const list = obj[field.name];
    const isBlocks = field.type === 'blocks';
    const canChange = structural(roles);
    const itemsEl = h('div', { class: 'items' });
    const errorEl = h('div', { class: 'field-error', hidden: true });
    const fieldsOf = (item) => (isBlocks ? field.blocks[item.blockType]?.fields || [] : field.fields);
    const labelOf = (item) => {
      const key = field.itemLabel || fieldsOf(item)[0]?.name;
      const v = key ? item[key] : null;
      const text = v && typeof v === 'object' ? v[ctx.view.locale] || v[ctx.defaultLocale] : v;
      return text ? String(text).slice(0, 80) : t('untitled');
    };
    const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('');
    const touch = () => { ctx.onChange(path); draw(); };
    const open = new Set();
    const draw = () => {
      clear(itemsEl);
      if (!list.length) add(itemsEl, h('div', { class: 'muted', style: { padding: '4px 2px' } }, t('noItems')));
      list.forEach((item, i) => {
        const body = h('div', { class: 'form is-nested' });
        for (const f of fieldsOf(item)) add(body, fieldRow(f, item, `${path}.#${item.id}`, roles));
        const title = h('b', { class: 'truncate' }, labelOf(item));
        body.addEventListener('input', () => { title.textContent = labelOf(item); });
        const card = h('div', { class: `item ${open.has(item.id) || list.length <= 2 ? '' : 'is-closed'}`, dataset: { item: item.id } },
          h('div', { class: 'item-head', onClick: (e) => { if (e.target.closest('button')) return; card.classList.toggle('is-closed'); if (card.classList.contains('is-closed')) open.delete(item.id); else open.add(item.id); } },
            h('span', { class: 'chev' }, icon('chevDown', 16)),
            isBlocks ? h('span', { class: 'item-type' }, L(field.blocks[item.blockType]?.label)) : null,
            title,
            canChange ? [
              btn('', { kind: 'ghost', ic: 'up', small: true, title: t('moveUp'), disabled: i === 0, onClick: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); touch(); } }),
              btn('', { kind: 'ghost', ic: 'down', small: true, title: t('moveDown'), disabled: i === list.length - 1, onClick: () => { list.splice(i + 1, 0, list.splice(i, 1)[0]); touch(); } }),
              btn('', { kind: 'ghost', ic: 'trash', small: true, title: t('remove'), onClick: () => { list.splice(i, 1); touch(); } }),
            ] : null),
          h('div', { class: 'item-body' }, body));
        add(itemsEl, card);
      });
    };
    const addItem = (blockType = null) => {
      const item = { id: newId() };
      if (blockType) item.blockType = blockType;
      for (const f of (blockType ? field.blocks[blockType].fields : field.fields)) {
        if (f.default !== undefined) item[f.name] = structuredClone(f.default);
        else if (f.type === 'boolean') item[f.name] = false;
      }
      list.push(item);
      open.add(item.id);
      touch();
      itemsEl.querySelector(`[data-item="${item.id}"] input, [data-item="${item.id}"] textarea`)?.focus();
    };
    const full = field.maxItems && list.length >= field.maxItems;
    const adder = !canChange ? null : isBlocks
      ? btn(t('addBlock'), { ic: 'plus', small: true, onClick: (e) => menu(e.currentTarget, Object.entries(field.blocks).map(([key, b]) => ({ label: L(b.label), onClick: () => addItem(key) }))) })
      : btn(t('addItem'), { ic: 'plus', small: true, onClick: () => { if (!(field.maxItems && list.length >= field.maxItems)) addItem(); } });
    draw();
    const el = h('div', { class: 'field', dataset: { path } },
      h('div', { class: 'field-label' }, h('span', null, L(field.label)), field.required ? h('span', { class: 'req' }, '*') : null,
        field.maxItems ? h('span', { class: 'count' }, `${list.length}/${field.maxItems}`) : null),
      field.help ? h('div', { class: 'field-help', style: { margin: '0 0 8px' } }, L(field.help)) : null,
      itemsEl, h('div', { style: { marginTop: '10px' } }, full ? null : adder), errorEl);
    rows.set(path, { el, setError: (msg) => { errorEl.hidden = !msg; clear(errorEl); if (msg) add(errorEl, icon('alert', 14), h('span', null, msg)); } });
    return el;
  }

  // ---------------------------------------------------------------- tabs

  function drawTabs() {
    if (!tabs) return;
    clear(tabsEl);
    for (const tab of tabs) {
      const n = lastErrors.filter((e) => e.tab === tab.key).length;
      add(tabsEl, h('button', { class: `tab ${tab.key === activeTab ? 'is-on' : ''}`, type: 'button', role: 'tab', 'aria-selected': tab.key === activeTab, onClick: () => api.showTab(tab.key) },
        L(tab.label), n ? h('span', { class: 'tab-err' }, n) : null));
    }
    for (const [key, panel] of panels) panel.hidden = key !== activeTab;
  }

  function render() {
    rows.clear();
    visibility.length = 0;
    panels.clear();
    clear(root);
    if (tabs) add(root, tabsEl);
    const keys = tabs ? tabs.map((x) => x.key) : ['main'];
    for (const key of keys) {
      const panel = h('div', { class: 'form', dataset: { tab: key }, role: tabs ? 'tabpanel' : null });
      panels.set(key, panel);
      add(root, panel);
    }
    for (const field of def.fields) {
      const key = tabs ? (keys.includes(field.tab) ? field.tab : keys[0]) : 'main';
      add(panels.get(key), fieldRow(field, data, '', null));
    }
    for (const [key, panel] of panels) {
      if (!panel.children.length) add(panel, h('div', { class: 'muted' }, t('noItems')));
      panel.hidden = key !== activeTab;
    }
    drawTabs();
    if (lastErrors.length) applyErrors(lastErrors.map((e) => e.raw));
  }

  // The row an error belongs to: the exact path, else the nearest parent that has a row.
  function rowFor(path) {
    let p = String(path || '');
    while (p) {
      if (rows.has(p)) return { key: p, row: rows.get(p) };
      const cut = p.lastIndexOf('.');
      p = cut < 0 ? '' : p.slice(0, cut);
    }
    return null;
  }

  function applyErrors(errors) {
    for (const row of rows.values()) row.setError(null);
    lastErrors = [];
    const seen = new Map();
    for (const e of errors || []) {
      const hit = rowFor(e.path);
      const tab = hit ? hit.row.el.closest('[data-tab]')?.dataset.tab || null : null;
      const text = `${e.locale ? `${e.locale.toUpperCase()}: ` : ''}${errorText(e)}`;
      lastErrors.push({ raw: e, tab, text, key: hit?.key || null });
      if (hit) {
        const all = seen.get(hit.key) || [];
        all.push(text);
        seen.set(hit.key, all);
      }
    }
    for (const [key, texts] of seen) rows.get(key).setError([...new Set(texts)].join(' · '));
    drawTabs();
    return lastErrors;
  }

  const api = {
    el: root,
    rerender: render,
    setErrors: applyErrors,
    showTab(key) { activeTab = key; drawTabs(); },
    setView(view) { Object.assign(ctx.view, view); render(); },
    focusPath(path) {
      const hit = rowFor(path);
      if (!hit) return false;
      const tab = hit.row.el.closest('[data-tab]')?.dataset.tab;
      if (tab) api.showTab(tab);
      let closed = hit.row.el.closest('.item.is-closed');
      while (closed) { closed.classList.remove('is-closed'); closed = closed.parentElement?.closest('.item.is-closed'); }
      hit.row.el.hidden = false;
      hit.row.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const target = hit.row.el.querySelector('input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])');
      if (target) setTimeout(() => target.focus({ preventScroll: true }), 150);
      return true;
    },
    labelFor(path) {
      const names = [];
      let fields = def.fields;
      for (const seg of String(path || '').split('.')) {
        if (seg[0] === '#') continue;
        const f = fields.find((x) => x.name === seg);
        if (!f) break;
        names.push(L(f.label));
        fields = f.fields || (f.blocks ? Object.values(f.blocks).flatMap((b) => b.fields) : []);
      }
      return names.join(' / ') || path;
    },
  };
  render();
  return api;
}

export { store };
