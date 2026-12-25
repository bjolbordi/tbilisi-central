// Larger form controls: opening hours, tags, record and photo pickers, the search-result preview.

import { h, clear, icon, btn, menu, modal, toast, debounce, emptyState, add } from './dom.js';
import { t, lang, errorText, apiErrorText } from './i18n.js';
import { get, qs, uploadFile, store } from './api.js';
import { DAYS, scheduleLines, scheduleProblems, getHoursState, formatHoursState, parseHM } from '/shared/hours.js';
import { makeS } from '/shared/strings.js';
import { clip } from '/shared/seo.js';

// "10", "1000", "10.30", "9:5" become "10:00", "10:00", "10:30", "09:05".
export function tidyTime(raw) {
  const s = String(raw ?? '').trim().replace(/[.,\s]/g, ':');
  if (!s) return '';
  let m = /^(\d{1,2}):(\d{1,2})$/.exec(s);
  if (!m) m = /^(\d{1,2})(\d{2})$/.exec(s);
  if (!m && /^\d{1,2}$/.test(s)) m = [s, s, '0'];
  if (!m) return s;
  const out = `${String(m[1]).padStart(2, '0')}:${String(m[2]).padStart(2, '0')}`;
  return parseHM(out) == null ? s : out;
}

export function intervalsEditor(list, onChange, disabled = false) {
  const el = h('div', { class: 'hours-ivs' });
  const draw = () => {
    clear(el);
    list.forEach((iv, i) => {
      const time = (key, label) => h('input', {
        class: 'input input-time', type: 'text', inputMode: 'numeric', placeholder: key === 'open' ? '10:00' : '22:00', value: iv[key] || '', disabled, 'aria-label': label,
        onChange: (e) => { iv[key] = tidyTime(e.target.value); e.target.value = iv[key]; onChange(); },
      });
      add(el, h('span', { class: 'hours-iv' }, time('open', t('dayOpen')), '–', time('close', t('dayClosed')),
        list.length > 1 && !disabled ? btn('', { kind: 'ghost', ic: 'x', small: true, title: t('remove'), onClick: () => { list.splice(i, 1); draw(); onChange(); } }) : null));
    });
    if (!disabled && list.length < 3) add(el, btn(list.length ? t('addInterval') : t('add'), { kind: 'ghost', ic: 'plus', small: true, onClick: () => { list.push({ open: '', close: '' }); draw(); onChange(); el.querySelector('.hours-iv:last-of-type input')?.focus(); } }));
  };
  draw();
  return el;
}

// value: the stored weekly array. set(next) stores a new array. An absent day means "unknown".
export function hoursEditor({ value, set, disabled = false, locale = 'ka' }) {
  const byDay = new Map((value || []).map((r) => [r.day, { day: r.day, closed: !!r.closed, intervals: (r.intervals || []).map((i) => ({ ...i })) }]));
  const el = h('div');
  const rowsEl = h('div', { class: 'hours' });
  const preview = h('div', { class: 'hours-preview' });
  const problemsEl = h('div', { class: 'field-error', hidden: true });
  const current = () => DAYS.filter((d) => byDay.has(d)).map((d) => byDay.get(d));

  const emit = () => {
    const next = current();
    set(next);
    drawPreview(next);
  };
  const drawPreview = (weekly) => {
    const S = makeS(locale, store.stringOverrides || {});
    const lines = scheduleLines({ weekly }, S);
    add(clear(preview), h('small', null, t('hoursPreview')));
    if (!lines.length) add(preview, t('hoursPreviewEmpty'));
    else {
      for (const line of lines) add(preview, h('div', null, line));
      const st = formatHoursState(getHoursState({ weekly }), S, locale);
      if (st) add(preview, h('div', { class: 'muted', style: { color: '#B8C0C7', marginTop: '6px' } }, t('nowState', { state: [st.label, st.detail].filter(Boolean).join(', ') })));
    }
    const problems = scheduleProblems({ weekly });
    rowsEl.querySelectorAll('.hours-row').forEach((r) => r.classList.remove('has-error'));
    for (const p of problems) {
      const m = /^weekly\.(\d+)/.exec(p.path);
      if (m && weekly[Number(m[1])]) rowsEl.querySelector(`[data-day="${weekly[Number(m[1])].day}"]`)?.classList.add('has-error');
    }
    problemsEl.hidden = !problems.length;
    clear(problemsEl);
    if (problems.length) add(problemsEl, icon('alert', 14), [...new Set(problems.map((p) => errorText(p)))].join('. '));
  };
  const draw = () => {
    clear(rowsEl);
    for (const day of DAYS) {
      const row = byDay.get(day);
      const mode = !row ? 'unknown' : row.closed ? 'closed' : 'open';
      const select = h('select', { class: 'select', disabled, 'aria-label': t(`day.${day}`), onChange: (e) => {
        const v = e.target.value;
        if (v === 'unknown') byDay.delete(day);
        else if (v === 'closed') byDay.set(day, { day, closed: true, intervals: [] });
        else byDay.set(day, { day, closed: false, intervals: row?.intervals?.length ? row.intervals : [{ open: '10:00', close: '22:00' }] });
        draw();
        emit();
      } },
      h('option', { value: 'unknown', selected: mode === 'unknown' }, t('dayUnknown')),
      h('option', { value: 'open', selected: mode === 'open' }, t('dayOpen')),
      h('option', { value: 'closed', selected: mode === 'closed' }, t('dayClosed')));
      add(rowsEl, h('div', { class: 'hours-row', dataset: { day } },
        h('div', { class: 'hours-day' }, t(`day.${day}`)), select,
        mode === 'open' ? intervalsEditor(row.intervals, emit, disabled) : h('div', { class: 'hours-ivs muted' }, mode === 'closed' ? t('dayClosed') : '')));
    }
  };
  const fill = (make) => { byDay.clear(); for (const d of DAYS) { const r = make(d); if (r) byDay.set(d, r); } draw(); emit(); };
  if (!disabled) {
    add(el, h('div', { class: 'hours-tools' },
      btn(t('preset1022'), { small: true, ic: 'bolt', onClick: () => fill((day) => ({ day, closed: false, intervals: [{ open: '10:00', close: '22:00' }] })) }),
      btn(t('copyToAll'), { small: true, ic: 'copy', onClick: () => {
        const first = byDay.get('mon');
        if (first) fill((day) => ({ day, closed: first.closed, intervals: first.intervals.map((i) => ({ ...i })) }));
      } }),
      btn(t('clearHours'), { small: true, kind: 'ghost', onClick: () => fill(() => null) })));
  }
  add(el, rowsEl, problemsEl, preview);
  draw();
  drawPreview(current());
  return el;
}

export function tagsInput({ value, set, disabled = false }) {
  const list = [...(value || [])];
  const input = h('input', { type: 'text', placeholder: t('tagsHint'), disabled, 'aria-label': t('add') });
  const box = h('div', { class: `tags-box ${disabled ? 'is-disabled' : ''}`, onClick: () => input.focus() });
  const commit = () => {
    const parts = input.value.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    for (const p of parts) if (!list.includes(p)) list.push(p);
    input.value = '';
    draw();
    set([...list]);
  };
  const draw = () => {
    box.querySelectorAll('.tag').forEach((n) => n.remove());
    list.forEach((tag, i) => box.insertBefore(h('span', { class: 'tag' }, tag,
      disabled ? null : h('button', { type: 'button', 'aria-label': `${t('remove')}: ${tag}`, onClick: (e) => { e.stopPropagation(); list.splice(i, 1); draw(); set([...list]); } }, icon('x', 13))), input));
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit(); }
    else if (e.key === 'Backspace' && !input.value && list.length) { list.pop(); draw(); set([...list]); }
  });
  input.addEventListener('blur', commit);
  add(box, input);
  draw();
  return box;
}

// A record (or several) from another collection.
export function relationPicker({ collection, value, many = false, set, disabled = false, refs }) {
  const el = h('div', { class: 'picker' });
  const def = store.schema.collections[collection];
  let ids = many ? [...(value || [])] : value ? [value] : [];
  const titleOf = (id) => refs[id]?.title || id;
  const search = async (q) => {
    const res = await get(`/c/${collection}${qs({ q, limit: 40, sort: 'title', locale: lang() })}`);
    return res.items.map((it) => ({
      label: it.title || t('untitled'), on: ids.includes(it.id),
      onClick: () => {
        refs[it.id] = { title: it.title, collection };
        if (many) ids = ids.includes(it.id) ? ids.filter((x) => x !== it.id) : [...ids, it.id];
        else ids = [it.id];
        commit();
      },
    }));
  };
  const commit = () => { set(many ? [...ids] : ids[0] || null); draw(); };
  const open = async (anchor) => {
    menu(anchor, await search(''), { search: (q) => search(q), width: 260 });
  };
  const draw = () => {
    clear(el);
    if (many) {
      for (const id of ids) {
        add(el, h('span', { class: 'tag' }, titleOf(id), disabled ? null : h('button', { type: 'button', 'aria-label': `${t('remove')}: ${titleOf(id)}`, onClick: () => { ids = ids.filter((x) => x !== id); commit(); } }, icon('x', 13))));
      }
      if (!disabled) add(el, btn(t('add'), { small: true, ic: 'plus', onClick: (e) => open(e.currentTarget) }));
      else if (!ids.length) add(el, h('span', { class: 'muted' }, t('notChosen')));
    } else {
      const b = h('button', { class: 'picker-btn', type: 'button', disabled, onClick: (e) => open(e.currentTarget) },
        icon(def?.icon || 'file', 16), h('span', { class: 'truncate' }, ids[0] ? titleOf(ids[0]) : h('span', { class: 'muted' }, t('notChosen'))), icon('chevDown', 15));
      add(el, b);
      if (ids[0] && !disabled) add(el, btn('', { kind: 'ghost', ic: 'x', small: true, title: t('clear'), onClick: () => { ids = []; commit(); } }));
      if (ids[0]) add(el, h('a', { class: 'btn btn-ghost btn-sm btn-icon', href: `#/c/${collection}/${ids[0]}`, title: t('open'), 'aria-label': t('open') }, icon('external', 15)));
    }
  };
  draw();
  return el;
}

export function thumb(url, alt = '') {
  return h('div', { class: 'ph' }, url ? h('img', { src: url, alt, loading: 'lazy' }) : icon('image', 22));
}

// Upload files one after another, reporting each failure by name.
export async function uploadMany(files, { archive = false } = {}) {
  const done = [];
  for (const file of files) {
    try {
      const doc = await uploadFile(file, { archive });
      done.push(doc);
      if (doc.duplicate) toast(`${t('alreadyUploaded')}: ${file.name}`, 'ok');
    } catch (err) {
      const first = err.data?.errors?.[0];
      toast(`${t('uploadFailed', { name: file.name })}. ${first ? errorText(first) : apiErrorText(err)}`, 'bad', 6000);
    }
  }
  return done;
}

export function dropZone(onFiles) {
  const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif,image/svg+xml', multiple: true, hidden: true, onChange: () => { if (input.files.length) onFiles([...input.files]); input.value = ''; } });
  const el = h('div', { class: 'drop' }, input,
    h('div', { class: 'row', style: { justifyContent: 'center', marginBottom: '6px' } }, icon('upload', 20)),
    h('div', null, h('b', null, t('dropHere'))),
    h('div', { class: 'muted', style: { fontSize: '12.5px', marginTop: '2px' } }, t('dropTypes', { mb: Math.round((store.config?.maxUploadBytes || 0) / 1048576) })),
    h('div', { style: { marginTop: '10px' } }, btn(t('upload'), { kind: 'dark', ic: 'upload', small: true, onClick: () => input.click() })));
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('is-over'); });
  el.addEventListener('dragleave', () => el.classList.remove('is-over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('is-over');
    const files = [...(e.dataTransfer?.files || [])];
    if (files.length) onFiles(files);
  });
  return el;
}

// The library in a dialog. Resolves with the chosen media records (or null).
export function chooseMedia({ multiple = false } = {}) {
  return new Promise((resolve) => {
    const picked = new Map();
    const grid = h('div', { class: 'grid-media', style: { padding: '0' } });
    const state = { q: '' };
    const canUpload = store.schema.permissions.collections.media.create;
    let dialog;
    const load = async () => {
      const res = await get(`/c/media${qs({ q: state.q, limit: 60, sort: '-updatedAt' })}`);
      clear(grid);
      if (!res.items.length) { add(grid, h('div', { style: { gridColumn: '1 / -1' } }, emptyState('image', t('nothingFound'), ''))); return; }
      for (const it of res.items) {
        const card = h('button', { type: 'button', class: `media-card ${picked.has(it.id) ? 'is-picked' : ''}`, onClick: () => {
          if (!multiple) { resolve([{ id: it.id, title: it.title, url: it.cols.url, alt: it.cols.alt?.ka || '' }]); dialog.close(true); return; }
          if (picked.has(it.id)) picked.delete(it.id); else picked.set(it.id, { id: it.id, title: it.title, url: it.cols.url, alt: it.cols.alt?.ka || '' });
          card.classList.toggle('is-picked');
        } }, thumb(it.cols.url, it.cols.alt?.ka || ''), h('div', { class: 'meta truncate' }, it.cols.alt?.[lang()] || it.cols.alt?.ka || h('span', { class: 'muted' }, t('noAlt'))));
        add(grid, card);
      }
    };
    const searchBox = h('div', { class: 'search', style: { maxWidth: 'none' } }, icon('search', 16),
      h('input', { class: 'input', type: 'search', placeholder: t('search'), 'aria-label': t('search'), onInput: debounce((e) => { state.q = e.target.value; load(); }, 220) }));
    const body = h('div', { class: 'stack' }, searchBox,
      canUpload ? dropZone(async (files) => { toast(t('uploading', { n: files.length })); const done = await uploadMany(files); if (done.length) { toast(t('uploaded', { n: done.length })); load(); } }) : null,
      grid);
    let settled = false;
    dialog = modal({
      title: t('mediaLibrary'), body, size: 'wide',
      onClose: (v) => { if (!settled && v !== true) resolve(null); },
      actions: multiple ? [
        { label: t('cancel'), onClick: (close) => close() },
        { label: t('choose'), kind: 'primary', onClick: (close) => { settled = true; resolve([...picked.values()]); close(true); } },
      ] : [{ label: t('cancel'), onClick: (close) => close() }],
    });
    load();
  });
}

export function mediaPicker({ value, many = false, set, disabled = false, refs }) {
  const el = h('div', { class: 'media-pick' });
  let ids = many ? [...(value || [])] : value ? [value] : [];
  const commit = () => { set(many ? [...ids] : ids[0] || null); draw(); };
  const pick = async () => {
    const chosen = await chooseMedia({ multiple: many });
    if (!chosen || !chosen.length) return;
    for (const m of chosen) refs[m.id] = { title: m.title, url: m.url, alt: m.alt, collection: 'media' };
    ids = many ? [...new Set([...ids, ...chosen.map((m) => m.id)])] : [chosen[0].id];
    commit();
  };
  const draw = () => {
    clear(el);
    ids.forEach((id, i) => {
      const ref = refs[id] || {};
      add(el, h('div', { class: 'mp' },
        h('a', { href: `#/c/media/${id}`, title: ref.alt || ref.title || '' }, thumb(ref.url, ref.alt || '')),
        !ref.alt ? h('span', { class: 'pill pill-warn pill-plain mp-warn' }, t('noAlt')) : null,
        disabled ? null : h('button', { type: 'button', 'aria-label': t('remove'), title: t('remove'), onClick: () => { ids.splice(i, 1); commit(); } }, icon('x', 13))));
    });
    if (!disabled && (many || !ids.length)) add(el, h('button', { type: 'button', class: 'media-add', onClick: pick }, h('span', null, icon('plus', 20)), t('chooseImage')));
    else if (!disabled && !many) add(el, btn(t('change'), { small: true, onClick: pick }));
    if (disabled && !ids.length) add(el, h('span', { class: 'muted' }, t('notChosen')));
  };
  draw();
  return el;
}

// How a page would look in a search result, with length meters.
export function seoPreview({ title, description, url, siteName }) {
  const full = !title || title === siteName ? siteName : `${title} | ${siteName}`;
  const tl = [...full].length;
  const dl = [...(description || '')].length;
  const meter = (n, good, max) => h('div', { class: 'meter' }, h('i', { class: n > max ? 'is-bad' : n < good ? 'is-warn' : '', style: { width: `${Math.min(100, (n / max) * 100)}%` } }));
  return h('div', { class: 'stack', style: { gap: '12px' } },
    h('div', { class: 'serp' },
      h('div', { class: 'serp-url' }, url),
      h('div', { class: 'serp-title' }, clip(full, 62)),
      h('div', { class: 'serp-desc' }, description ? clip(description, 160) : h('span', { class: 'muted' }, t('seo.descMissing')))),
    h('div', null, h('div', { class: 'muted', style: { fontSize: '12px' } }, t('seoTitleLen', { n: tl })), meter(tl, 20, 62)),
    h('div', null, h('div', { class: 'muted', style: { fontSize: '12px' } }, t('seoDescLen', { n: dl })), meter(dl, 70, 160)));
}

