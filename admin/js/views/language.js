// Two pages about language: what still needs translating, and the short
// wording of the visitor site (buttons, hours phrases, page titles).

import { h, clear, icon, btn, busy, toast, confirmBox, menu, debounce, relTime, fmtDate, emptyState, skeletonRows, add } from '../dom.js';
import { t, L, apiErrorText, errorText } from '../i18n.js';
import { store, get, put, qs } from '../api.js';
import { nav, go, hashFor } from '../router.js';
import { langBadges } from './list.js';

const hasLocalized = (fields) => fields.some((f) => f.localized || (f.fields && hasLocalized(f.fields)) || (f.blocks && Object.values(f.blocks).some((b) => hasLocalized(b.fields))));

// ------------------------------------------------------------ translations

export async function renderTranslations(root, { query }) {
  document.title = `Tbilisi Central · ${t('translations')}`;
  const s = store.schema;
  const state = { collection: query.collection || '', state: query.state || '', locale: query.locale || '', page: Number(query.page) || 1 };
  const LIMIT = 50;
  const summaryEl = h('div', { class: 'dash', style: { marginBottom: '16px' } });
  const filtersEl = h('div', { class: 'filters' });
  const body = h('div', { class: 'card' }, skeletonRows(8));
  add(root, h('div', { class: 'page-head' }, h('div', { class: 'grow' }, h('h1', { class: 'page-title' }, t('translations')), h('p', { class: 'page-sub' }, t('trIntro')))),
    summaryEl, filtersEl, body);

  const sync = () => go(hashFor('translations', { collection: state.collection, state: state.state, locale: state.locale, page: state.page > 1 ? state.page : '' }), { replace: true, silent: true });
  const set = (patch) => { Object.assign(state, patch, patch.page ? {} : { page: 1 }); reload(); };

  function drawSummary(res) {
    clear(summaryEl);
    for (const loc of res.locales) {
      const n = res.summary[loc];
      const total = n.ok + n.outdated + n.missing;
      const pct = (x) => (total ? `${(x / total) * 100}%` : '0%');
      const part = (key, label, color) => h('button', {
        type: 'button', class: `chip ${state.state === key && state.locale === loc ? 'is-on' : ''}`,
        onClick: () => set(state.state === key && state.locale === loc ? { state: '', locale: '' } : { state: key, locale: loc }),
      }, h('i', { class: 'dot', style: { display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: color } }), `${label}: ${n[key]}`);
      add(summaryEl, h('section', { class: `card ${res.locales.length > 1 ? 'span-6' : ''}` }, h('div', { class: 'card-body stack', style: { gap: '12px' } },
        h('div', { class: 'row' }, h('span', { class: 'lang' }, loc), h('b', null, t(loc)), h('span', { class: 'grow' }),
          h('b', null, total ? `${Math.round((n.ok / total) * 100)}%` : t('trNone'))),
        h('div', { class: 'bar' }, h('i', { class: 'b-ok', style: { width: pct(n.ok) } }), h('i', { class: 'b-warn', style: { width: pct(n.outdated) } }), h('i', { class: 'b-bad', style: { width: pct(n.missing) } })),
        h('div', { class: 'row-wrap' }, part('missing', t('trMissing'), 'var(--bad)'), part('outdated', t('trOutdated'), '#E0A100'), part('ok', t('trOk'), 'var(--ok)')))));
    }
  }

  function drawFilters() {
    clear(filtersEl);
    const cols = Object.values(s.collections).filter((d) => hasLocalized(d.fields));
    const cur = s.collections[state.collection];
    const chip = h('button', { class: `chip ${cur ? 'is-on' : ''}`, type: 'button', 'aria-haspopup': 'menu', onClick: (e) => {
      if (e.target.closest('.chip-x')) return;
      menu(chip, [{ label: t('all'), on: !cur, onClick: () => set({ collection: '' }) }, { sep: true },
        ...cols.map((d) => ({ label: L(d.label), ic: d.icon, on: d.slug === state.collection, onClick: () => set({ collection: d.slug }) }))]);
    } }, cur ? `${t('collection')}: ${L(cur.label)}` : t('collection'),
    cur ? h('span', { class: 'chip-x', role: 'button', 'aria-label': t('clear'), onClick: () => set({ collection: '' }) }, icon('x', 13)) : icon('chevDown', 14));
    add(filtersEl, chip);
    if (state.state) {
      add(filtersEl, h('button', { class: 'chip is-on', type: 'button', onClick: () => set({ state: '', locale: '' }) },
        `${t('state')}: ${t(`tr.${state.state}`, { lang: state.locale ? t(state.locale) : t('all') })}`, h('span', { class: 'chip-x' }, icon('x', 13))));
    }
    if (state.collection || state.state) add(filtersEl, btn(t('clearFilters'), { kind: 'ghost', small: true, onClick: () => set({ collection: '', state: '', locale: '' }) }));
  }

  function draw(res) {
    clear(body);
    const globalsShown = state.page === 1 && !state.collection
      ? res.globals.filter((g) => !state.state || (state.locale ? g.trState[state.locale] === state.state : Object.values(g.trState).includes(state.state))) : [];
    if (!res.items.length && !globalsShown.length) {
      add(body, state.collection || state.state
        ? emptyState('search', t('nothingFound'), t('emptySearch'), btn(t('clearFilters'), { onClick: () => set({ collection: '', state: '', locale: '' }) }))
        : emptyState('check', t('trAllDone'), ''));
      return;
    }
    const target = (trState) => res.locales.find((l) => trState[l] === 'missing') || res.locales.find((l) => trState[l] === 'outdated') || res.locales[0];
    const row = (href, ic, title, section, trState, updatedAt) => h('tr', { tabindex: '0', onClick: (e) => { if (!e.target.closest('a')) go(href); }, onKeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go(href); } },
      h('td', null, h('div', { class: 'cell-title' }, h('span', { class: 'muted' }, icon(ic || 'file', 17)), h('b', null, title || t('untitled')))),
      h('td', { class: 'muted' }, section),
      h('td', null, langBadges(trState)),
      h('td', null, updatedAt ? h('span', { class: 'muted nowrap', title: fmtDate(updatedAt, true) }, relTime(updatedAt)) : ''),
      h('td', { style: { textAlign: 'right' } }, h('a', { class: 'btn btn-sm', href }, icon('translate', 15), t('trOpen'))));
    const rows = [
      ...globalsShown.map((g) => row(hashFor(`g/${g.global}`, { lang: target(g.trState) }), s.globals[g.global]?.icon, L(s.globals[g.global]?.label) || g.title, '·', g.trState, g.updatedAt)),
      ...res.items.map((it) => row(hashFor(`c/${it.collection}/${it.id}`, { lang: target(it.trState) }), s.collections[it.collection]?.icon, it.title, L(s.collections[it.collection]?.label), it.trState, it.updatedAt)),
    ];
    add(body, h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
      h('thead', null, h('tr', null, h('th', null, t('col.title')), h('th', null, t('collection')), h('th', null, t('col.translation')), h('th', null, t('col.updatedAt')), h('th', null, ''))),
      h('tbody', null, rows))));
    const from = (state.page - 1) * LIMIT + 1;
    const to = Math.min(res.total, state.page * LIMIT);
    if (res.total > LIMIT) {
      add(body, h('div', { class: 'table-foot' }, h('span', { class: 'grow' }, t('rangeOf', { from, to, n: res.total })),
        btn(t('prev'), { small: true, ic: 'chevLeft', disabled: state.page <= 1, onClick: () => set({ page: state.page - 1 }) }),
        btn(t('next'), { small: true, disabled: to >= res.total, onClick: () => set({ page: state.page + 1 }) })));
    }
  }

  let ticket = 0;
  async function reload() {
    const mine = ++ticket;
    sync();
    drawFilters();
    try {
      const res = await get(`/translations${qs({ collection: state.collection, state: state.state, locale: state.locale, page: state.page, limit: LIMIT })}`);
      if (mine !== ticket) return;
      drawSummary(res);
      draw(res);
    } catch (err) {
      if (mine !== ticket) return;
      add(clear(body), emptyState('alert', apiErrorText(err), ''));
    }
  }
  await reload();
}

// ------------------------------------------------------------ site wording

const GROUPS = ['nav', 'ui', 'shops', 'shop', 'rail', 'contact', 'gallery', 'tour', 'page', 'hours', 'directory', 'media', 'notice'];
const placeholders = (text) => [...String(text || '').matchAll(/\{(\w+)\}/g)].map((m) => m[0]);

export async function renderStrings(root) {
  document.title = `Tbilisi Central · ${t('strings')}`;
  const perms = store.schema.permissions;
  if (!perms.strings) throw Object.assign(new Error('forbidden'), { code: 'forbidden' });
  const locales = store.config.locales;
  const dl = store.config.defaultLocale;
  const mayEdit = (loc) => perms.stringsFull || (store.user.role === 'translator' && loc !== dl && (store.user.locales || []).includes(loc));

  add(root, h('div', { class: 'card' }, skeletonRows(8)));
  let { defaults, overrides } = await get('/strings');
  const vals = {};
  const fill = () => {
    for (const key of Object.keys(defaults)) vals[key] = Object.fromEntries(locales.map((l) => [l, overrides[key]?.[l] || defaults[key][l] || '']));
  };
  fill();
  let dirty = false;
  let onlyChanged = false;
  let q = '';
  nav.guard = () => dirty;

  const isChanged = (key) => locales.some((l) => vals[key][l] !== (defaults[key][l] || ''));
  const lost = (key, loc) => placeholders(defaults[key][loc]).filter((ph) => vals[key][loc] && !vals[key][loc].includes(ph));

  const saveBtn = btn(t('save'), { kind: 'primary', ic: 'save', disabled: true, onClick: (e) => save(e.currentTarget) });
  const searchInput = h('input', { class: 'input', type: 'search', placeholder: t('search'), 'aria-label': t('search') });
  const listEl = h('div');
  const touch = () => { if (!dirty) { dirty = true; saveBtn.disabled = false; } };

  function row(key) {
    const el = h('div', { class: 'str-row', dataset: { key } });
    const warnEl = h('div', { class: 'field-error', hidden: true });
    const resetBtn = btn('', { kind: 'ghost', ic: 'undo', small: true, title: t('strReset'), onClick: () => {
      for (const l of locales) if (mayEdit(l)) vals[key][l] = defaults[key][l] || '';
      for (const input of el.querySelectorAll('textarea')) input.value = vals[key][input.lang];
      touch();
      mark();
    } });
    const mark = () => {
      el.classList.toggle('is-changed', isChanged(key));
      resetBtn.hidden = !isChanged(key) || !locales.some(mayEdit);
      const missing = locales.flatMap((l) => lost(key, l).map((ph) => `${l.toUpperCase()}: ${t('strPlaceholderLost', { ph })}`));
      warnEl.hidden = !missing.length;
      clear(warnEl);
      if (missing.length) add(warnEl, icon('alert', 14), h('span', null, missing.join(' · ')));
    };
    const cell = (loc) => {
      const input = h('textarea', { class: 'textarea', rows: 1, lang: loc, value: vals[key][loc], disabled: !mayEdit(loc), placeholder: defaults[key][loc] || '', 'aria-label': `${key} ${loc}`,
        onInput: () => { vals[key][loc] = input.value; touch(); mark(); grow(); } });
      input.style.minHeight = '38px';
      const grow = () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight + 2, 200)}px`; };
      requestAnimationFrame(grow);
      return h('div', null, h('div', { class: 'row', style: { marginBottom: '4px' } }, h('span', { class: 'lang' }, loc)), input);
    };
    add(el, h('div', { class: 'str-key' }, key, warnEl), locales.map(cell), h('div', null, resetBtn));
    mark();
    return el;
  }

  function draw() {
    clear(listEl);
    const needle = q.toLowerCase();
    const keys = Object.keys(defaults).filter((key) => (!onlyChanged || isChanged(key))
      && (!needle || key.toLowerCase().includes(needle) || locales.some((l) => vals[key][l].toLowerCase().includes(needle))));
    if (!keys.length) { add(listEl, h('div', { class: 'card' }, emptyState('search', t('nothingFound'), t('strNothing')))); return; }
    const groupOf = (key) => (GROUPS.includes(key.split('.')[0]) ? key.split('.')[0] : 'other');
    for (const g of [...GROUPS, 'other']) {
      const mine = keys.filter((key) => groupOf(key) === g);
      if (!mine.length) continue;
      add(listEl, h('section', { class: 'card str-group' },
        h('div', { class: 'card-head' }, h('h3', { class: 'grow' }, t(`strGroup.${g}`)), h('span', { class: 'muted' }, mine.length)),
        mine.map(row)));
    }
  }

  async function save(button) {
    const anyLost = Object.keys(defaults).some((key) => locales.some((l) => lost(key, l).length));
    if (anyLost && !(await confirmBox({ title: t('save'), text: t('strLostConfirm'), confirm: t('save') }))) return;
    busy(button, async () => {
      try {
        const res = await put('/strings', { strings: vals });
        defaults = res.defaults;
        overrides = res.overrides;
        store.stringOverrides = overrides;
        fill();
        dirty = false;
        saveBtn.disabled = true;
        draw();
        toast(t('saved'));
      } catch (err) {
        const first = err.data?.errors?.[0] || err.data?.denied?.[0];
        toast(first ? `${first.path}: ${errorText(first)}` : apiErrorText(err), 'bad', 6000);
      }
    });
  }

  searchInput.addEventListener('input', debounce(() => { q = searchInput.value.trim(); draw(); }, 200));
  const onKey = (e) => {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (dirty) save(saveBtn); }
  };
  document.addEventListener('keydown', onKey);

  clear(root);
  add(root, h('div', { class: 'edit-bar' },
      h('div', { class: 'grow', style: { minWidth: '220px' } }, h('h1', { class: 'edit-title' }, t('strings'))),
      locales.some(mayEdit) ? saveBtn : null),
    h('p', { class: 'page-sub', style: { margin: '0 0 14px' } }, t('strIntro')),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search', 16), searchInput),
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', onChange: (e) => { onlyChanged = e.target.checked; draw(); } }), h('span', { class: 'switch-track' }), h('span', { class: 'switch-label' }, t('strOnlyChanged')))),
    !locales.some(mayEdit) ? h('div', { class: 'notice-box', style: { marginBottom: '14px' } }, icon('lock', 16), h('span', null, t('readOnlyRole'))) : null,
    listEl);
  draw();
}
