// One list page for every collection: search, filter chips, sorting, saved
// views, bulk actions, the bin. Photos get a grid with an upload area.

import { h, clear, icon, btn, menu, modal, toast, confirmBox, debounce, fmtDate, relTime, emptyState, skeletonRows, busy, add } from '../dom.js';
import { t, L, lang, apiErrorText, errorText } from '../i18n.js';
import { store, get, post, del, qs } from '../api.js';
import { go, hashFor } from '../router.js';
import { dropZone, uploadMany, thumb } from '../widgets.js';

const optionCache = new Map();

function fieldByPath(def, path) {
  let fields = def.fields;
  let field = null;
  for (const seg of String(path).split('.')) {
    field = fields.find((f) => f.name === seg);
    if (!field) return null;
    fields = field.fields || [];
  }
  return field;
}

export function statusPill(item, def) {
  if (!def.drafts) return null;
  if (item.status === 'draft') return h('span', { class: 'pill' }, t('status.draft'));
  if (item.dirty) return h('span', { class: 'pill pill-warn' }, t('status.changedShort'));
  if (def.public && !item.isPublic) return h('span', { class: 'pill pill-warn' }, t('status.notLive'));
  return h('span', { class: 'pill pill-ok' }, t('status.published'));
}

export function langBadges(trState) {
  const locs = store.config.locales.filter((l) => l !== store.config.defaultLocale);
  return h('span', { class: 'row', style: { gap: '4px' } }, locs.map((l) => {
    const st = trState?.[l] || 'none';
    return h('span', { class: `lang lang-${st}`, title: st === 'none' ? t('trNone') : t(`tr.${st}`, { lang: t(l) }) }, l);
  }));
}

export async function renderList(root, { collection, query }) {
  const def = store.schema.collections[collection];
  if (!def) throw Object.assign(new Error('notFound'), { code: 'notFound' });
  const perms = store.schema.permissions.collections[collection];
  const isMedia = collection === 'media';
  document.title = `Tbilisi Central · ${L(def.label)}`;

  const state = {
    q: query.q || '', sort: query.sort || '', page: Number(query.page) || 1, trashed: query.trashed === '1',
    filters: Object.fromEntries(Object.entries(query).filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v])),
  };
  const selected = new Set();
  let data = null;
  let views = [];

  const toQuery = () => ({ q: state.q, sort: state.sort, page: state.page > 1 ? state.page : '', trashed: state.trashed ? '1' : '', ...Object.fromEntries(Object.entries(state.filters).map(([k, v]) => [`f.${k}`, v])) });
  const sync = () => go(hashFor(`c/${collection}`, toQuery()), { replace: true, silent: true });

  // ------------------------------------------------------------- layout
  const countEl = h('p', { class: 'page-sub' });
  const searchInput = h('input', { class: 'input', type: 'search', value: state.q, placeholder: t('searchIn', { name: L(def.label) }), 'aria-label': t('search') });
  const clearBtn = h('button', { class: 'search-clear', type: 'button', 'aria-label': t('clear'), hidden: !state.q, onClick: () => { searchInput.value = ''; state.q = ''; state.page = 1; clearBtn.hidden = true; reload(); searchInput.focus(); } }, icon('x', 14));
  const filtersEl = h('div', { class: 'filters' });
  const body = h('div', { class: 'card' });
  const bulkEl = h('div');
  const viewsBtn = btn(t('views'), { ic: 'star', onClick: (e) => openViews(e.currentTarget) });
  const binBtn = h('a', { class: `btn ${state.trashed ? 'btn-dark' : ''}`, href: hashFor(`c/${collection}`, state.trashed ? {} : { trashed: '1' }) }, icon(state.trashed ? 'chevLeft' : 'trash', 17), state.trashed ? t('backToList') : t('bin'));

  searchInput.addEventListener('input', debounce(() => { state.q = searchInput.value.trim(); state.page = 1; clearBtn.hidden = !state.q; reload(); }, 240));

  add(root, h('div', { class: 'page-head' },
      h('div', { class: 'grow' }, h('h1', { class: 'page-title' }, state.trashed ? `${L(def.label)}: ${t('bin')}` : L(def.label)), countEl),
      perms.create && !state.trashed && !isMedia ? h('a', { class: 'btn btn-primary', href: `#/c/${collection}/new` }, icon('plus', 17), t('newItem', { name: L(def.singular).toLowerCase() })) : null),
    isMedia && perms.create && !state.trashed ? h('div', { style: { marginBottom: '14px' } }, dropZone(async (files) => {
      toast(t('uploading', { n: files.length }));
      const done = await uploadMany(files);
      if (done.length) { toast(t('uploaded', { n: done.length })); reload(); }
    })) : null,
    def.siteNote ? h('div', { class: 'notice-box', style: { marginBottom: '14px' } }, icon('info', 16), h('span', null, L(def.siteNote))) : null,
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search', 16), searchInput, clearBtn), h('div', { class: 'grow' }), viewsBtn, perms.trash ? binBtn : null),
    filtersEl, body, bulkEl);

  // ------------------------------------------------------------ filters
  async function optionsFor(key) {
    if (key === 'status') return ['draft', 'published', 'changed'].map((v) => ({ value: v, label: t(`status.${v === 'changed' ? 'changedShort' : v}`) }));
    if (key === 'translation') {
      return store.config.locales.filter((l) => l !== store.config.defaultLocale)
        .flatMap((l) => ['missing', 'outdated', 'ok'].map((s) => ({ value: `${l}:${s}`, label: t(`tr.${s}`, { lang: t(l) }) })));
    }
    if (key === 'noLogo') return [{ value: '1', label: t('f.noLogo.1') }, { value: '0', label: t('f.noLogo.0') }];
    if (key === 'noAlt') return [{ value: '1', label: t('f.noAlt.1') }];
    const f = fieldByPath(def, key);
    if (!f) return [];
    if (f.type === 'boolean') return [{ value: '1', label: t('yes') }, { value: '0', label: t('no') }];
    if (f.options) return f.options.map((o) => ({ value: o.value, label: L(o.label) }));
    if (f.type === 'relation') {
      if (!optionCache.has(f.relationTo)) {
        const res = await get(`/c/${f.relationTo}${qs({ limit: 200, sort: 'title', locale: lang() })}`);
        optionCache.set(f.relationTo, res.items.map((i) => ({ value: i.id, label: i.title })));
      }
      return optionCache.get(f.relationTo);
    }
    return [];
  }
  const filterLabel = (key) => (['status', 'translation', 'noLogo', 'noAlt'].includes(key) ? t(`f.${key}`) : L(fieldByPath(def, key)?.label) || key);

  async function drawFilters() {
    clear(filtersEl);
    if (state.trashed) return;
    for (const key of def.filters || []) {
      const opts = await optionsFor(key);
      if (!opts.length) continue;
      const cur = state.filters[key];
      const curLabel = cur != null ? opts.find((o) => o.value === cur)?.label || cur : null;
      const chip = h('button', { class: `chip ${cur != null ? 'is-on' : ''}`, type: 'button', 'aria-haspopup': 'menu', onClick: (e) => {
        if (e.target.closest('.chip-x')) return;
        menu(chip, [
          { label: t('all'), on: cur == null, onClick: () => setFilter(key, null) },
          { sep: true },
          ...opts.map((o) => ({ label: o.label, on: o.value === cur, onClick: () => setFilter(key, o.value) })),
        ]);
      } }, cur != null ? `${filterLabel(key)}: ${curLabel}` : filterLabel(key),
      cur != null ? h('span', { class: 'chip-x', role: 'button', 'aria-label': t('clear'), onClick: () => setFilter(key, null) }, icon('x', 13)) : icon('chevDown', 14));
      add(filtersEl, chip);
    }
    if (Object.keys(state.filters).length) add(filtersEl, btn(t('clearFilters'), { kind: 'ghost', small: true, onClick: () => { state.filters = {}; state.page = 1; drawFilters(); reload(); } }));
  }
  function setFilter(key, value) {
    if (value == null) delete state.filters[key]; else state.filters[key] = value;
    state.page = 1;
    drawFilters();
    reload();
  }

  // ---------------------------------------------------------- saved views
  async function openViews(anchor) {
    try { views = (await get(`/views${qs({ collection })}`)).items; } catch { views = []; }
    const items = [];
    if (!views.length) items.push({ title: t('noViews') });
    for (const v of views) {
      items.push({ label: v.name, hint: v.shared ? t('shareView') : '', ic: 'star', onClick: () => go(hashFor(`c/${collection}`, v.query)) });
    }
    items.push({ sep: true });
    items.push({ label: t('saveView'), ic: 'save', onClick: saveView });
    const mine = views.filter((v) => v.mine || store.schema.permissions.users);
    if (mine.length) {
      items.push({ sep: true }, { title: t('delete') });
      for (const v of mine) items.push({ label: v.name, ic: 'trash', danger: true, onClick: async () => { try { await del(`/views/${v.id}`); toast(t('destroyed')); } catch (err) { toast(apiErrorText(err), 'bad'); } } });
    }
    menu(anchor, items, { width: 240 });
  }
  function saveView() {
    const name = h('input', { class: 'input', type: 'text', maxLength: 60, autofocus: true });
    const shared = h('input', { type: 'checkbox' });
    modal({
      title: t('saveView'),
      body: h('div', { class: 'stack' }, h('label', { class: 'field' }, h('div', { class: 'field-label' }, t('viewName')), name),
        store.schema.permissions.users ? h('label', { class: 'check' }, shared, t('shareView')) : null),
      actions: [
        { label: t('cancel'), onClick: (close) => close() },
        { label: t('save'), kind: 'primary', onClick: async (close) => {
          if (!name.value.trim()) { name.focus(); return; }
          const q = toQuery();
          delete q.page;
          try { await post('/views', { collection, name: name.value.trim(), query: q, shared: shared.checked }); toast(t('saved')); close(); } catch (err) { toast(apiErrorText(err), 'bad'); }
        } },
      ],
    });
  }

  // --------------------------------------------------------------- cells
  function cell(item, col) {
    if (col === 'title') {
      const logo = item.cols.logo ? data.refs[item.cols.logo]?.url : isMedia ? item.cols.url : null;
      const showThumb = isMedia || collection === 'tenants';
      return h('div', { class: 'cell-title' },
        showThumb ? h('span', { class: 'thumb' }, logo ? h('img', { src: logo, alt: '', loading: 'lazy' }) : (item.title || '?').trim()[0]?.toUpperCase()) : null,
        h('span', { class: 'grow', style: { minWidth: 0 } }, h('b', null, item.title || t('untitled')),
          item.publishAt ? h('small', null, `${t('status.scheduled')}: ${fmtDate(item.publishAt, true)}`) : null),
        item.attention && !state.trashed ? h('span', { class: 'dot-attn', title: t('needsAttention') }) : null);
    }
    if (col === 'status') return statusPill(item, def) || '';
    if (col === 'translation') return langBadges(item.trState);
    if (col === 'updatedAt') return h('span', { class: 'muted nowrap', title: `${fmtDate(item.updatedAt, true)} · ${item.updatedBy || ''}` }, relTime(item.updatedAt));
    if (col === 'createdAt') return h('span', { class: 'muted nowrap', title: fmtDate(item.createdAt, true) }, relTime(item.createdAt));
    const f = fieldByPath(def, col);
    const v = item.cols[col];
    if (!f) return '';
    if (f.type === 'boolean') return v ? h('span', { class: 'pill pill-ok pill-plain' }, icon('check', 13), t('yes')) : h('span', { class: 'muted' }, t('no'));
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return h('span', { class: 'muted' }, '·');
    if (f.options) return [].concat(v).map((x) => L(f.options.find((o) => o.value === x)?.label) || x).join(', ');
    if (f.type === 'relation') return [].concat(v).map((id) => data.refs[id]?.title || '?').join(', ');
    if (f.localized) return h('span', { class: 'truncate', style: { display: 'inline-block', maxWidth: '320px' } }, v[lang()] || v[store.config.defaultLocale] || '');
    if (f.type === 'date') return h('span', { class: 'nowrap' }, fmtDate(v));
    return String(v);
  }
  const colLabel = (col) => (['title', 'status', 'translation', 'updatedAt', 'createdAt'].includes(col) ? t(`col.${col}`) : L(fieldByPath(def, col)?.label) || col);
  const sortable = (col) => col === 'title' || col === 'updatedAt' || col === 'createdAt' || (!col.includes('.') && ['select', 'number', 'date', 'text'].includes(fieldByPath(def, col)?.type) && !fieldByPath(def, col)?.localized);

  // --------------------------------------------------------------- table
  function drawBulk() {
    clear(bulkEl);
    if (!selected.size) return;
    const run = (action, confirmText = null, danger = false) => async (e) => {
      const b = e.currentTarget;
      if (confirmText && !(await confirmBox({ title: b.textContent, text: confirmText, danger }))) return;
      busy(b, async () => {
        try {
          const res = await post(`/c/${collection}/bulk`, { ids: [...selected], action });
          if (res.failed.length) {
            const first = res.failed[0];
            const why = first.errors?.[0] ? errorText(first.errors[0]) : apiErrorText({ code: first.code });
            toast(`${res.ok.length} ✓ · ${res.failed.length} ✕ (${why})`, res.ok.length ? 'ok' : 'bad', 6000);
          } else toast(`${res.ok.length} ✓`);
          selected.clear();
          reload();
        } catch (err) { toast(apiErrorText(err), 'bad'); }
      });
    };
    add(bulkEl, h('div', { class: 'bulkbar', role: 'region', 'aria-label': t('selected', { n: selected.size }) },
      h('b', null, t('selected', { n: selected.size })),
      state.trashed ? [
        perms.trash ? btn(t('restore'), { ic: 'undo', onClick: run('restore') }) : null,
        perms.destroy ? btn(t('destroy'), { ic: 'trash', onClick: run('destroy', t('destroyText'), true) }) : null,
      ] : [
        perms.publish ? btn(t('publish'), { kind: 'primary', ic: 'check', onClick: run('publish') }) : null,
        perms.publish ? btn(t('unpublish'), { onClick: run('unpublish', t('unpublishText')) }) : null,
        perms.trash ? btn(t('toBin'), { ic: 'trash', onClick: run('trash', t('toBinText')) }) : null,
      ],
      btn('', { kind: 'ghost', ic: 'x', small: true, title: t('clear'), onClick: () => { selected.clear(); draw(); } })));
  }

  function draw() {
    clear(body);
    countEl.textContent = t('total', { n: data.total });
    if (!data.items.length) {
      const filtered = state.q || Object.keys(state.filters).length;
      add(body, state.trashed ? emptyState('trash', t('emptyBin'), '')
        : filtered ? emptyState('search', t('nothingFound'), t('emptySearch'), btn(t('clearFilters'), { onClick: () => { state.q = ''; searchInput.value = ''; clearBtn.hidden = true; state.filters = {}; drawFilters(); reload(); } }))
          : emptyState(def.icon, t('emptyList'), perms.create && !isMedia ? t('emptyListText') : '', perms.create && !isMedia ? h('a', { class: 'btn btn-primary', href: `#/c/${collection}/new` }, icon('plus', 17), t('newRecord')) : null));
      drawBulk();
      return;
    }
    const canSelect = perms.trash || perms.publish;
    if (isMedia && !state.trashed) {
      add(body, h('div', { class: 'grid-media' }, data.items.map((it) => h('a', { class: 'media-card', href: `#/c/media/${it.id}`, style: { textDecoration: 'none' } },
        thumb(it.cols.url, it.cols.alt?.ka || ''),
        it.cols.isArchive ? h('span', { class: 'pill pill-accent pill-plain flag' }, t('archive')) : null,
        h('div', { class: 'meta' }, h('div', { class: 'truncate' }, it.cols.alt?.[lang()] || it.cols.alt?.ka || h('span', { class: 'pill pill-warn pill-plain' }, t('noAlt'))),
          h('div', { class: 'muted truncate' }, [it.cols.year, relTime(it.updatedAt)].filter(Boolean).join(' · ')))))));
    } else {
      const cols = (def.list?.columns || ['title']).filter((c) => !(state.trashed && c === 'status'));
      const sortNow = state.sort || def.list?.sort || '-updatedAt';
      const allOn = data.items.every((i) => selected.has(i.id));
      const head = h('tr', null,
        canSelect ? h('th', { class: 'col-check' }, h('input', { type: 'checkbox', checked: allOn, 'aria-label': t('selectAll'), onChange: (e) => { for (const i of data.items) { if (e.target.checked) selected.add(i.id); else selected.delete(i.id); } draw(); } })) : null,
        cols.map((c) => h('th', { 'aria-sort': sortNow === c ? 'ascending' : sortNow === `-${c}` ? 'descending' : null }, sortable(c)
          ? h('button', { type: 'button', onClick: () => { state.sort = sortNow === c ? `-${c}` : c; state.page = 1; reload(); } }, colLabel(c), sortNow === c ? icon('up', 13) : sortNow === `-${c}` ? icon('down', 13) : null)
          : colLabel(c))));
      const rowsEl = data.items.map((it) => {
        const open = () => go(`#/c/${collection}/${it.id}`);
        return h('tr', { class: selected.has(it.id) ? 'is-selected' : '', tabindex: '0', onClick: (e) => { if (!e.target.closest('input, a, button')) open(); }, onKeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); } },
          canSelect ? h('td', { class: 'col-check' }, h('input', { type: 'checkbox', checked: selected.has(it.id), 'aria-label': it.title, onChange: (e) => { if (e.target.checked) selected.add(it.id); else selected.delete(it.id); draw(); } })) : null,
          cols.map((c) => h('td', null, cell(it, c))));
      });
      add(body, h('div', { class: 'table-wrap' }, h('table', { class: 'table' }, h('thead', null, head), h('tbody', null, rowsEl))));
    }
    const from = (data.page - 1) * data.limit + 1;
    const to = Math.min(data.total, data.page * data.limit);
    add(body, h('div', { class: 'table-foot' },
      h('span', { class: 'grow' }, t('rangeOf', { from, to, n: data.total })),
      btn(t('prev'), { small: true, ic: 'chevLeft', disabled: data.page <= 1, onClick: () => { state.page = data.page - 1; reload(); window.scrollTo(0, 0); } }),
      btn(t('next'), { small: true, disabled: to >= data.total, onClick: () => { state.page = data.page + 1; reload(); window.scrollTo(0, 0); } })));
    drawBulk();
  }

  let ticket = 0;
  async function reload() {
    const mine = ++ticket;
    sync();
    if (!data) add(clear(body), skeletonRows(8));
    try {
      const res = await get(`/c/${collection}${qs({ q: state.q, sort: state.sort, page: state.page, limit: isMedia ? 48 : 25, trashed: state.trashed ? '1' : '', locale: lang(), ...Object.fromEntries(Object.entries(state.filters).map(([k, v]) => [`f.${k}`, v])) })}`);
      if (mine !== ticket) return;
      data = res;
      draw();
    } catch (err) {
      if (mine !== ticket) return;
      add(clear(body), emptyState('alert', apiErrorText(err), ''));
    }
  }

  drawFilters();
  await reload();
}
