// One editor page for every collection and every global: the form, the
// language bar, what stands between the record and the site, translation
// state, the search-result preview, versions and history.

import { h, clear, icon, btn, busy, toast, modal, confirmBox, menu, debounce, clone, fmtDate, relTime, fmtBytes, emptyState, skeletonRows, anyOverlay, add } from '../dom.js';
import { t, L, lang, errorText, apiErrorText } from '../i18n.js';
import { store, get, post, put, ApiError } from '../api.js';
import { nav, go } from '../router.js';
import { createForm } from '../form.js';
import { seoPreview } from '../widgets.js';
import { statusPill } from './list.js';
import { actionText } from './dashboard.js';
import { slugify } from '/shared/translit.js';
import { seoHealth } from '/shared/seo.js';

const ROUTE_KEY = { categories: 'category' };
const SHOW_USAGE = new Set(['media', 'categories', 'floors', 'schedules']);

const hasLocalized = (fields) => fields.some((f) => f.localized || (f.fields && hasLocalized(f.fields)) || (f.blocks && Object.values(f.blocks).some((b) => hasLocalized(b.fields))));

const todayIn = (timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

function toLocalInput(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function blankData(def) {
  const data = {};
  for (const f of def.fields) if (f.default !== undefined) data[f.name] = clone(f.default);
  return data;
}

// A panel that slides in from the right, for lists that are read rather than filled in.
function drawer({ title, body }) {
  const prev = document.activeElement;
  const panel = h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const overlay = h('div', { class: 'overlay' }, panel);
  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (prev && prev.focus) prev.focus();
  };
  const onKey = (e) => { if (e.key === 'Escape' && overlay === document.body.lastElementChild) { e.stopPropagation(); close(); } };
  const closeBtn = btn('', { kind: 'ghost', ic: 'x', small: true, title: t('close'), onClick: close });
  add(panel, h('div', { class: 'modal-head' }, h('h3', null, title), closeBtn), h('div', { class: 'modal-body grow' }, body));
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey, true);
  add(document.body, overlay);
  setTimeout(() => closeBtn.focus(), 30);
  return { close };
}

const panel = (title, ...body) => h('section', { class: 'card panel' }, h('div', { class: 'card-body' }, title ? h('h4', null, title) : null, body));

export async function renderEdit(root, { kind, collection, id, query }) {
  const isGlobal = kind === 'g';
  const def = isGlobal ? store.schema.globals[collection] : store.schema.collections[collection];
  if (!def) throw new ApiError(404, { error: 'notFound' });
  const cfg = store.config;
  const locales = cfg.locales;
  const dl = cfg.defaultLocale;
  const others = locales.filter((l) => l !== dl);
  const base = isGlobal ? `/g/${collection}` : `/c/${collection}`;
  const listHash = `#/c/${collection}`;
  const routeTpl = isGlobal ? null : store.schema.routes[ROUTE_KEY[collection] || collection] || null;
  const hasSlug = def.fields.some((f) => f.type === 'slug');
  const hasSeo = def.fields.some((f) => f.name === 'seo') && !!routeTpl;
  const localized = hasLocalized(def.fields) && locales.length > 1;
  const ownSite = (() => { try { return new URL(cfg.siteUrl).origin === location.origin; } catch { return true; } })();

  let isNew = !isGlobal && id === 'new';
  let doc;
  let data;
  let form;
  let dirty = false;
  let canEdit = false;
  let perms = {};
  let keepTab = query.tab || null;
  let checkTicket = 0;
  let focusOnce = query.focus || null;
  const view = { locale: dl, compare: null };
  if (others.includes(query.lang)) { view.locale = query.lang; view.compare = query.lang; }
  else if (store.user.role === 'translator') {
    const mine = (store.user.locales || []).find((l) => others.includes(l));
    if (mine) { view.locale = mine; view.compare = mine; }
  }

  add(root, h('div', { class: 'card' }, skeletonRows(10)));
  if (isNew) {
    const p = store.schema.permissions.collections[collection];
    if (!p.create) throw new ApiError(403, { error: 'forbidden' });
    doc = { id: null, data: blankData(def), status: 'draft', dirty: false, translation: {}, warnings: [], attentionItems: [], refs: {}, permissions: p };
  } else {
    doc = await get(isGlobal ? base : `${base}/${id}`);
  }

  const titleText = () => {
    if (isGlobal) return L(def.label);
    const v = data?.[def.titleField];
    const text = v && typeof v === 'object' ? v[lang()] || v[dl] || Object.values(v).find(Boolean) || '' : v == null ? '' : String(v);
    return text || (isNew ? t('newItem', { name: L(def.singular).toLowerCase() }) : t('untitled'));
  };
  const slugSourceText = () => {
    const src = def.slugFrom ? data[def.slugFrom] : null;
    return src && typeof src === 'object' ? src.en || src[dl] || '' : src || '';
  };
  const slugPrefix = () => (routeTpl && hasSlug ? routeTpl.replace('{locale}', view.compare ? dl : view.locale).replace('{slug}', '') : null);
  const pathOnSite = (loc) => routeTpl.replace('{locale}', loc).replace('{slug}', data.slug || slugify(slugSourceText()) || '');
  const currentTab = () => {
    const i = [...form.el.querySelectorAll('.tab')].findIndex((b) => b.classList.contains('is-on'));
    return i >= 0 ? def.tabs?.[i]?.key || null : null;
  };

  // ---------------------------------------------------------------- actions

  function failed(err, showErrors) {
    if (err.code === 'invalid' && err.data.errors) {
      const list = showErrors(err.data.errors);
      toast(t('fixErrors'), 'bad');
      if (list[0]) focusError(list[0].raw);
    } else if (err.code === 'fieldForbidden' && err.data.denied) {
      showErrors(err.data.denied);
      toast(t('err.fieldForbidden'), 'bad');
    } else if (err.code === 'conflict') {
      modal({
        title: t('conflict'),
        body: h('p', { class: 'muted' }, t('conflictText', { name: err.data.updatedBy || '?' })),
        actions: [
          { label: t('stay'), onClick: (close) => close() },
          { label: t('reload'), kind: 'primary', onClick: async (close) => { close(); await reload(); } },
        ],
      });
    } else if (err.code === 'referenced') {
      modal({
        title: t('err.referenced'),
        body: h('div', { class: 'stack' }, h('p', { class: 'muted' }, t('referenced')),
          h('ul', { class: 'card-list', style: { padding: '0' } }, (err.data.references || []).map((r) => h('li', null,
            h('a', { href: r.global ? `#/g/${r.global}` : `#/c/${r.collection}/${r.id}` }, icon(r.global ? 'gear' : store.schema.collections[r.collection]?.icon || 'file', 16),
              h('span', { class: 'grow truncate' }, r.title || t('untitled')), h('span', { class: 'muted' }, r.global ? '' : L(store.schema.collections[r.collection]?.singular))))))),
        actions: [{ label: t('close'), onClick: (close) => close() }],
      });
    } else {
      toast(apiErrorText(err), 'bad');
    }
  }

  let showErrors = () => [];
  let focusError = () => {};

  async function reload() {
    try {
      doc = await get(isGlobal ? base : `${base}/${doc.id}`);
      mount();
    } catch (err) { toast(apiErrorText(err), 'bad'); }
  }

  async function save({ reviewed = null, quiet = false } = {}) {
    if (!canEdit) return false;
    keepTab = currentTab();
    try {
      const created = !isGlobal && !doc.id;
      if (isGlobal) doc = await put(base, { data, baseUpdatedAt: doc.updatedAt, reviewed });
      else if (created) doc = await post(base, { data });
      else doc = await put(`${base}/${doc.id}`, { data, baseUpdatedAt: doc.updatedAt, reviewed });
      dirty = false;
      if (created) {
        isNew = false;
        go(`#/c/${collection}/${doc.id}`, { replace: true, silent: true });
      }
      mount();
      if (!quiet) toast(created ? t('created') : def.drafts && doc.status === 'published' && doc.dirty ? t('savedNotPublished') : t('saved'));
      return true;
    } catch (err) {
      failed(err, showErrors);
      return false;
    }
  }

  async function act(action, { body = {}, done = null, message = null } = {}) {
    keepTab = currentTab();
    try {
      const res = await post(`${base}/${doc.id}/${action}`, body);
      if (done) { done(res); return true; }
      doc = res;
      mount();
      if (message) toast(message);
      return true;
    } catch (err) {
      failed(err, showErrors);
      return false;
    }
  }

  async function publish() {
    if ((dirty || isNew) && !(await save({ quiet: true }))) return;
    await act('publish', { message: t('published') });
  }

  async function unpublish() {
    if (!(await confirmBox({ title: t('unpublish'), text: t('unpublishText'), confirm: t('unpublish') }))) return;
    await act('unpublish', { message: t('unpublished') });
  }

  async function trash() {
    if (!(await confirmBox({ title: t('toBin'), text: t('toBinText'), confirm: t('toBin'), danger: true }))) return;
    await act('trash', { done: () => { dirty = false; toast(t('movedToBin')); go(listHash); } });
  }

  async function destroy() {
    if (!(await confirmBox({ title: t('destroy'), text: t('destroyText'), confirm: t('destroy'), danger: true }))) return;
    await act('destroy', { done: () => { dirty = false; toast(t('destroyed')); go(`${listHash}?trashed=1`); } });
  }

  async function duplicate() {
    if (dirty && !(await save({ quiet: true }))) return;
    await act('duplicate', { done: (copy) => { toast(t('duplicated')); go(`#/c/${collection}/${copy.id}`); } });
  }

  async function setSchedule(at) {
    if (at && dirty && !(await save({ quiet: true }))) return false;
    try {
      doc = await post(`${base}/${doc.id}/schedule`, { at });
      mount();
      toast(at ? t('scheduledFor', { date: fmtDate(at, true) }) : t('scheduleCancelled'));
      return true;
    } catch (err) {
      const first = err.data?.errors?.[0];
      toast(first ? errorText(first) : apiErrorText(err), 'bad');
      return false;
    }
  }

  function scheduleDialog() {
    const input = h('input', { class: 'input', type: 'datetime-local', value: doc.publishAt ? toLocalInput(doc.publishAt) : '', min: toLocalInput(new Date().toISOString()) });
    modal({
      title: t('schedule'),
      body: h('label', { class: 'field' }, h('div', { class: 'field-label' }, t('scheduleAt')), input, h('div', { class: 'field-help' }, t('scheduleHelp'))),
      actions: [
        { label: t('cancel'), onClick: (close) => close() },
        doc.publishAt ? { label: t('unschedule'), kind: 'danger', onClick: async (close) => { if (await setSchedule(null)) close(); } } : null,
        { label: t('schedule'), kind: 'primary', onClick: async (close) => {
          const when = input.value ? new Date(input.value) : null;
          if (!when || Number.isNaN(when.getTime())) { input.focus(); return; }
          if (await setSchedule(when.toISOString())) close();
        } },
      ].filter(Boolean),
    });
  }

  async function openVersions() {
    const body = h('div', null, skeletonRows(5));
    const d = drawer({ title: t('versions'), body });
    try {
      const res = await get(isGlobal ? `${base}/versions` : `${base}/${doc.id}/versions`);
      clear(body);
      if (!res.items.length) { add(body, emptyState('history', t('noVersions'), '')); return; }
      add(body, h('ul', { class: 'activity', style: { padding: '0' } }, res.items.map((v, i) => h('li', { style: { alignItems: 'center' } },
        h('span', { class: 'grow' }, h('b', null, t(`ver.${v.kind}`)), ` · ${v.createdBy || 'system'}`,
          h('div', { class: 'muted', style: { fontSize: '12px' } }, `${fmtDate(v.createdAt, true)} · ${relTime(v.createdAt)}`)),
        i === 0 ? h('span', { class: 'pill pill-plain' }, t('versionCurrent'))
          : !isGlobal && canEdit && perms.fullWrite ? btn(t('restore'), { small: true, ic: 'undo', onClick: async (e) => {
            const b = e.currentTarget;
            if (!(await confirmBox({ title: t('versionRestore'), text: t('versionRestoreText'), confirm: t('versionRestore') }))) return;
            busy(b, async () => {
              try {
                doc = await post(`${base}/${doc.id}/versions/${v.id}/restore`);
                d.close();
                mount();
                toast(t('versionRestored'));
              } catch (err) { failed(err, showErrors); d.close(); }
            });
          } }) : null))));
    } catch (err) {
      add(clear(body), emptyState('alert', apiErrorText(err), ''));
    }
  }

  async function openHistory() {
    const body = h('div', null, skeletonRows(5));
    drawer({ title: t('history'), body });
    try {
      const res = await get(`${base}/${doc.id}/history`);
      clear(body);
      if (!res.items.length) { add(body, emptyState('history', t('noHistory'), '')); return; }
      const fieldName = (p) => {
        const segs = String(p).split('.');
        const loc = locales.includes(segs[segs.length - 1]) ? segs.pop() : null;
        return `${form.labelFor(segs.join('.'))}${loc ? ` (${loc.toUpperCase()})` : ''}`;
      };
      add(body, h('ul', { class: 'activity', style: { padding: '0' } }, res.items.map((a) => h('li', null,
        h('span', { class: 'grow' }, actionText({ userName: a.userName, action: a.action, title: '' }),
          a.detail?.changed?.length ? h('div', { class: 'muted', style: { fontSize: '12px' } }, `${t('changedFields')}: ${[...new Set(a.detail.changed.map(fieldName))].join(', ')}`) : null,
          a.detail?.at ? h('div', { class: 'muted', style: { fontSize: '12px' } }, fmtDate(a.detail.at, true)) : null),
        h('time', { title: fmtDate(a.at, true) }, relTime(a.at))))));
    } catch (err) {
      add(clear(body), emptyState('alert', apiErrorText(err), ''));
    }
  }

  // ------------------------------------------------------------------ page

  function mount() {
    perms = doc.permissions || {};
    const trashed = !!doc.deletedAt;
    canEdit = !trashed && !!(isNew ? perms.create : perms.update);
    data = clone(doc.data);
    dirty = false;
    nav.guard = () => dirty;
    const refs = { ...(doc.refs || {}) };
    document.title = `Tbilisi Central · ${titleText()}`;

    // -- top bar
    const titleEl = h('h1', { class: 'edit-title truncate' }, titleText());
    const pillEl = h('span', { class: 'row' });
    const saveBtn = btn(t('save'), { kind: def.drafts ? '' : 'primary', ic: 'save', onClick: (e) => busy(e.currentTarget, () => save()) });
    const publishBtn = def.drafts && perms.publish && !trashed
      ? btn(doc.status === 'published' ? t('publishChanges') : t('publish'), { kind: 'primary', ic: 'check', onClick: (e) => busy(e.currentTarget, publish) }) : null;
    const moreBtn = !isNew ? btn('', { ic: 'dots', title: t('more'), onClick: (e) => openMore(e.currentTarget) }) : null;

    const syncBar = () => {
      saveBtn.disabled = !canEdit || (!dirty && !isNew);
      if (publishBtn) publishBtn.disabled = !(dirty || isNew || doc.status !== 'published' || doc.dirty);
      clear(pillEl);
      if (trashed) add(pillEl, h('span', { class: 'pill pill-bad' }, t('bin')));
      else if (dirty) add(pillEl, h('span', { class: 'pill pill-warn' }, t('unsaved')));
      else if (!isNew) add(pillEl, statusPill(doc, def) || (doc.updatedAt ? h('span', { class: 'pill pill-ok' }, t('status.saved')) : ''));
      if (doc.publishAt && !trashed) add(pillEl, h('span', { class: 'pill pill-info' }, `${t('status.scheduled')}: ${fmtDate(doc.publishAt, true)}`));
    };

    function openMore(anchor) {
      const items = [];
      if (trashed) {
        if (perms.trash) items.push({ label: t('restore'), ic: 'undo', onClick: () => act('restore', { message: t('restored') }) });
        if (perms.destroy) items.push({ label: t('destroy'), ic: 'trash', danger: true, onClick: destroy });
      } else {
        if (def.drafts && perms.publish) items.push({ label: t('schedule'), ic: 'calendar', on: !!doc.publishAt, onClick: scheduleDialog });
        if (def.drafts && perms.publish && doc.status === 'published') items.push({ label: t('unpublish'), ic: 'eye', onClick: unpublish });
        if (!isGlobal && perms.create && collection !== 'media') items.push({ label: t('duplicate'), ic: 'copy', onClick: duplicate });
        if (items.length) items.push({ sep: true });
        items.push({ label: t('versions'), ic: 'history', onClick: openVersions });
        if (!isGlobal) items.push({ label: t('history'), ic: 'clock', onClick: openHistory });
        if (!isGlobal && perms.trash) items.push({ sep: true }, { label: t('toBin'), ic: 'trash', danger: true, onClick: trash });
      }
      menu(anchor, items, { width: 240 });
    }

    // -- language bar
    const langbar = h('div', { class: 'langbar' });
    const drawLangbar = () => {
      clear(langbar);
      const state = (l) => (l === dl ? null : doc.translation?.[l]?.state || null);
      add(langbar, h('span', { class: 'langbar-label' }, t('contentLang')),
        h('div', { class: 'seg', role: 'group', 'aria-label': t('contentLang') }, locales.map((l) => h('button', {
          type: 'button', title: t(l), class: (view.compare ? l === dl || l === view.compare : l === view.locale) ? 'is-on' : '',
          onClick: () => setView(view.compare && l !== dl ? { locale: l, compare: l } : { locale: l, compare: null }),
        }, l.toUpperCase()))),
        others.length ? h('label', { class: 'switch' },
          h('input', { type: 'checkbox', checked: !!view.compare, onChange: (e) => {
            const target = others.includes(view.locale) ? view.locale : others[0];
            setView(e.target.checked ? { locale: target, compare: target } : { locale: view.locale, compare: null });
          } }),
          h('span', { class: 'switch-track' }), h('span', { class: 'switch-label' }, t('sideBySide'))) : null,
        h('span', { class: 'grow' }),
        others.filter((l) => state(l) && state(l) !== 'none').map((l) => h('span', { class: `lang lang-${state(l)}`, title: t(`tr.${state(l)}`, { lang: t(l) }) }, l)));
    };

    // -- the form
    const formCtx = {
      user: store.user, fullWrite: !!perms.fullWrite, canEdit, locales, defaultLocale: dl, view, refs,
      translation: doc.translation || {}, today: todayIn(cfg.timezone || 'Asia/Tbilisi'),
      slugPrefix: slugPrefix(), slugSource: slugSourceText,
      onChange: () => {
        if (!dirty) { dirty = true; syncBar(); }
        titleEl.textContent = titleText();
        drawSeoSoon();
      },
    };
    form = createForm({ def, data, ctx: formCtx });
    if (keepTab) form.showTab(keepTab);

    const setView = (v) => {
      keepTab = currentTab();
      Object.assign(view, v);
      formCtx.slugPrefix = slugPrefix();
      form.setView(view);
      if (keepTab) form.showTab(keepTab);
      drawLangbar();
      drawSeo();
    };

    // -- errors above the form
    const errorsBox = h('div', { hidden: true });
    showErrors = (errors) => {
      const list = form.setErrors(errors);
      clear(errorsBox);
      errorsBox.hidden = !list.length;
      if (list.length) {
        add(errorsBox, h('div', { class: 'notice-box is-bad', role: 'alert' }, icon('alert', 16), h('div', null,
          h('b', null, t('errorsTitle', { n: list.length })),
          h('ul', null, list.map((e) => h('li', null, h('button', { type: 'button', onClick: () => focusError(e.raw) }, `${form.labelFor(e.raw.path)}: ${e.text}`)))))));
      }
      return list;
    };
    focusError = (e) => {
      if (e.locale && e.locale !== dl && view.compare !== e.locale && view.locale !== e.locale) setView({ locale: e.locale, compare: e.locale });
      form.focusPath(e.path);
    };

    // -- notices about the record and about what this person may do
    const notices = h('div', { class: 'stack', style: { gap: '10px' } });
    if (def.siteNote) add(notices, h('div', { class: 'notice-box' }, icon('info', 16), h('span', null, L(def.siteNote))));
    if (trashed) {
      add(notices, h('div', { class: 'notice-box is-warn' }, icon('trash', 16), h('span', { class: 'grow' }, t('inBinNotice')),
        perms.trash ? btn(t('restore'), { small: true, ic: 'undo', onClick: (e) => busy(e.currentTarget, () => act('restore', { message: t('restored') })) }) : null));
    } else if (!canEdit) {
      add(notices, h('div', { class: 'notice-box' }, icon('lock', 16), h('span', null, t('readOnlyRole'))));
    } else if (store.user.role === 'translator') {
      add(notices, h('div', { class: 'notice-box' }, icon('translate', 16), h('span', null, t('translatorRole', { langs: (store.user.locales || []).map((l) => t(l)).join(', ') || '·' }))));
    }
    if (!trashed && (doc.attentionItems || []).length) {
      add(notices, h('div', { class: 'notice-box is-warn' }, icon('alert', 16), h('span', null,
        h('b', null, `${t('needsAttention')}: `), doc.attentionItems.map((a) => `${t(`attn.${a.code}`)}${a.date ? ` (${fmtDate(a.date)})` : ''}`).join(' · '))));
    }
    if (!def.drafts && canEdit && (isGlobal || def.public)) {
      add(notices, h('div', { class: 'notice-box' }, icon('info', 16), h('span', null, t('liveOnSave'))));
    }

    // -- a photo shows itself
    const preview = collection === 'media' && data.url ? h('div', { class: 'card' }, h('div', { class: 'card-body stack' },
      h('div', { class: 'preview-img' }, h('img', { src: data.url, alt: data.alt?.[dl] || '' })),
      h('dl', { class: 'kv' },
        h('dt', null, L(def.fields.find((f) => f.name === 'mime')?.label)), h('dd', null, data.mime || ''),
        h('dt', null, L(def.fields.find((f) => f.name === 'size')?.label)), h('dd', null, fmtBytes(data.size)),
        data.width && data.height ? [h('dt', null, 'px'), h('dd', null, `${data.width} × ${data.height}`)] : null,
        h('dt', null, L(def.fields.find((f) => f.name === 'url')?.label)), h('dd', { class: 'mono truncate' }, data.url)))) : null;

    // -- side panels
    const aside = h('div', { class: 'edit-aside' });

    if (!isNew) {
      const kv = h('dl', { class: 'kv' });
      const row = (label, value) => { if (value) add(kv, h('dt', null, label), h('dd', null, value)); };
      if (def.drafts) row(t('col.status'), statusPill(doc, def));
      row(t('updatedWhen'), doc.updatedAt ? h('span', { title: fmtDate(doc.updatedAt, true) }, relTime(doc.updatedAt)) : null);
      row(t('updatedBy'), doc.updatedBy || null);
      if (def.drafts) row(t('publishedWhen'), doc.publishedAt ? fmtDate(doc.publishedAt, true) : null);
      const extra = [];
      if (def.drafts && def.public && doc.status === 'published' && !doc.isPublic) {
        extra.push(h('div', { class: 'notice-box is-warn' }, icon('alert', 16), h('span', null, t('publicRule'))));
      }
      if (doc.publishAt && !trashed) {
        extra.push(h('div', { class: 'notice-box' }, icon('calendar', 16), h('span', { class: 'grow' }, t('scheduledFor', { date: fmtDate(doc.publishAt, true) })),
          perms.publish ? btn(t('change'), { small: true, onClick: scheduleDialog }) : null));
      }
      if (routeTpl && doc.slug && (!def.drafts || doc.status === 'published')) {
        const shown = (doc.availableLocales || locales).filter((l) => locales.includes(l));
        extra.push(h('div', null, h('div', { class: 'muted', style: { fontSize: '12px', marginBottom: '4px' } }, t('siteAddress')),
          shown.map((l) => {
            const p = routeTpl.replace('{locale}', l).replace('{slug}', doc.slug);
            return doc.isPublic && !ownSite
              ? h('a', { class: 'row mono', href: cfg.siteUrl + p, target: '_blank', rel: 'noopener' }, icon('external', 13), h('span', { class: 'truncate' }, p))
              : h('div', { class: 'mono truncate', title: p }, p);
          })));
      }
      add(aside, panel(t('statusPanel'), kv, extra.length ? h('div', { class: 'stack', style: { gap: '10px', marginTop: '12px' } }, extra) : null));
    }

    const checkEl = def.drafts && !isNew && !trashed ? h('div') : null;
    const checkLine = (cls, ic, e) => h('li', null, h('span', { class: cls }, icon(ic, 15)),
      h('button', { type: 'button', onClick: () => focusError(e) }, `${form.labelFor(e.path)}: ${e.locale ? `${e.locale.toUpperCase()}: ` : ''}${errorText(e)}`));
    const drawCheck = (errors, warnings) => {
      clear(checkEl);
      const settled = doc.status === 'published' && !doc.dirty;
      if (settled && !errors.length && !warnings.length) return;
      const body = [];
      if (errors.length || !settled) {
        body.push(h('h4', null, errors.length ? t('blockers') : t('statusPanel')),
          h('ul', { class: 'checklist' }, errors.length ? errors.map((e) => checkLine('ic-bad', 'x', e))
            : h('li', null, h('span', { class: 'ic-ok' }, icon('check', 15)), h('span', null, t('readyToPublish')))));
      }
      if (warnings.length) {
        body.push(h('h4', { style: { marginTop: body.length ? '14px' : '0' } }, t('warnings')),
          h('ul', { class: 'checklist' }, warnings.map((e) => checkLine('ic-warn', 'alert', e))));
      }
      if (dirty) body.push(h('p', { class: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, t('checkAfterSave')));
      add(checkEl, h('section', { class: 'card panel' }, h('div', { class: 'card-body' }, body)));
    };
    if (checkEl) {
      add(aside, checkEl);
      const mine = ++checkTicket;
      get(`${base}/${doc.id}/check`).then((res) => { if (mine === checkTicket && checkEl.isConnected) drawCheck(res.errors, res.warnings); }).catch(() => {});
    } else if (!isNew && (doc.warnings || []).length) {
      add(aside, panel(t('warnings'), h('ul', { class: 'checklist' }, doc.warnings.map((e) => checkLine('ic-warn', 'alert', e)))));
    }

    if (localized && !isNew && others.length) {
      const blocks = others.map((loc) => {
        const st = doc.translation?.[loc] || { state: 'none', total: 0, ok: 0, missing: 0, outdated: 0, fields: [] };
        const mayTranslate = canEdit && (perms.fullWrite || (store.user.role === 'translator' && (store.user.locales || []).includes(loc)));
        const todo = st.fields.filter((f) => f.status !== 'ok');
        return h('div', { class: 'stack', style: { gap: '8px' } },
          h('div', { class: 'row' }, h('span', { class: `lang lang-${st.state}` }, loc), h('b', { class: 'grow' }, t(loc)),
            h('span', { class: 'muted', style: { fontSize: '12.5px' } }, st.state === 'none' ? t('trNone') : `${st.ok} / ${st.total}`)),
          todo.length ? h('ul', { class: 'checklist' }, todo.slice(0, 6).map((f) => h('li', null,
            h('span', { class: f.status === 'missing' ? 'ic-bad' : 'ic-warn' }, icon(f.status === 'missing' ? 'x' : 'alert', 14)),
            h('button', { type: 'button', onClick: () => { setView({ locale: loc, compare: loc }); form.focusPath(f.path); } },
              `${form.labelFor(f.path)}: ${t(f.status === 'missing' ? 'trMissing' : 'trOutdated').toLowerCase()}`))),
            todo.length > 6 ? h('li', { class: 'muted' }, t('andMore', { n: todo.length - 6 })) : null) : null,
          h('div', { class: 'row-wrap' },
            btn(t('sideBySide'), { small: true, ic: 'columns', onClick: () => setView({ locale: loc, compare: loc }) }),
            st.outdated && mayTranslate ? btn(t('confirmTranslation'), { small: true, ic: 'check', onClick: async (e) => {
              const b = e.currentTarget;
              if (!(await confirmBox({ title: t('confirmTranslation'), text: t('confirmTranslationText') }))) return;
              busy(b, async () => { if (await save({ reviewed: { locale: loc }, quiet: true })) toast(t('translationConfirmed')); });
            } }) : null));
      });
      add(aside, panel(t('translations'), h('div', { class: 'stack' }, blocks)));
    }

    const seoEl = hasSeo ? h('div') : null;
    const drawSeo = () => {
      if (!seoEl) return;
      const loc = view.compare || view.locale;
      const s = data.seo || {};
      const tv = data[def.titleField];
      const local = def.displayField ? data[def.displayField]?.[loc] : null;
      const own = local || (tv && typeof tv === 'object' ? tv[loc] || '' : tv || '');
      const siteName = (cfg.siteName && typeof cfg.siteName === 'object' ? cfg.siteName[loc] || cfg.siteName[dl] : cfg.siteName) || 'Tbilisi Central';
      const title = s.title?.[loc] || own;
      const written = s.description?.[loc] || data.description?.[loc] || data.excerpt?.[loc] || '';
      const description = written || (collection === 'tenants' && own ? [own, refs[data.category]?.title, siteName].filter(Boolean).join(', ') : '');
      const notes = own ? seoHealth({ title: { [loc]: title }, description: { [loc]: written }, noindex: !!s.noindex, locales: [loc] }) : [];
      add(clear(seoEl), panel(`${t('seoPreview')} · ${loc.toUpperCase()}`,
        own ? seoPreview({ title, description, url: cfg.siteUrl + pathOnSite(loc), siteName }) : h('p', { class: 'muted' }, t('seoNoLocale')),
        notes.length ? h('ul', { class: 'checklist', style: { marginTop: '12px' } }, notes.map((n) => h('li', null,
          h('span', { class: n.level === 'info' ? 'ic-ok' : 'ic-warn' }, icon(n.level === 'info' ? 'info' : 'alert', 14)), h('span', null, t(`seo.${n.code}`))))) : null,
        own && def.drafts && !doc.isPublic ? h('p', { class: 'muted', style: { fontSize: '12px', marginTop: '10px' } }, t('seoNotLive')) : null));
    };
    const drawSeoSoon = debounce(() => { if (seoEl?.isConnected) drawSeo(); }, 250);
    if (seoEl) add(aside, seoEl);

    if (!isGlobal && !isNew && SHOW_USAGE.has(collection)) {
      const usedEl = h('div', { class: 'muted' }, '...');
      add(aside, panel(t('usedIn'), usedEl));
      get(`${base}/${doc.id}/references`).then((res) => {
        clear(usedEl);
        if (!res.items.length) { add(usedEl, t('notUsed')); return; }
        usedEl.className = '';
        add(usedEl, h('ul', { class: 'checklist' }, res.items.slice(0, 12).map((r) => h('li', null,
          h('span', { class: 'muted' }, icon(r.global ? 'gear' : store.schema.collections[r.collection]?.icon || 'file', 14)),
          h('a', { href: r.global ? `#/g/${r.global}` : `#/c/${r.collection}/${r.id}` }, r.title || t('untitled')))),
        res.items.length > 12 ? h('li', { class: 'muted' }, t('andMore', { n: res.items.length - 12 })) : null));
      }).catch(() => { add(clear(usedEl), '·'); });
    }

    // -- put it together
    clear(root);
    add(root, h('div', { class: 'edit-bar' },
        h('div', { class: 'grow', style: { minWidth: '220px' } },
          isGlobal ? null : h('div', { class: 'crumbs' }, h('a', { href: trashed ? `${listHash}?trashed=1` : listHash }, L(def.label)), icon('chevRight', 13), pillEl),
          h('div', { class: 'row' }, titleEl, isGlobal ? pillEl : null)),
        canEdit ? saveBtn : null, publishBtn, moreBtn),
      h('div', { class: `edit-grid ${aside.children.length ? '' : 'is-wide'}` },
        h('div', { class: 'stack' }, notices.children.length ? notices : null, errorsBox, preview,
          h('div', { class: 'card' }, localized ? langbar : null, form.el)),
        aside.children.length ? aside : null));
    drawLangbar();
    drawSeo();
    syncBar();
    if (focusOnce) { const p = focusOnce; focusOnce = null; setTimeout(() => form.focusPath(p), 60); }
  }

  const onKey = (e) => {
    if (!root.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!anyOverlay() && canEdit && (dirty || isNew)) save();
    }
  };
  document.addEventListener('keydown', onKey);

  mount();
}
