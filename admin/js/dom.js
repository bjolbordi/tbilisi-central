// Small DOM toolkit: element builder, icons, toasts, modals, menus.
// No HTML strings anywhere, so text from the database can never become markup.

import { t, lang } from './i18n.js';

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k in el && k !== 'list' && k !== 'form') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, children);
  return el;
}

// Put children into an element. Unlike the browser's own append(), nothing and `false` are skipped
// and lists are unpacked, so a missing piece can never show up on the page as the word "null".
export function add(el, ...children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function clear(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5M5.5 9v11h13V9M10 20v-6h4v6',
  store: 'M4 9l1.2-5h13.6L20 9M4 9h16M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9M5.5 11.5V20h13v-8.5M10 20v-5h4v5',
  tag: 'M3 12V4h8l10 10-8 8L3 12ZM7.5 8h.01',
  layers: 'm12 3 9 5-9 5-9-5 9-5ZM3 13l9 5 9-5M3 17.5l9 5 9-5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2',
  bell: 'M6 16V10a6 6 0 0 1 12 0v6l2 2H4l2-2ZM10 21h4',
  file: 'M6 3h8l4 4v14H6V3ZM14 3v4h4M9 12h6M9 16h6',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2V5ZM17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5',
  image: 'M4 5h16v14H4V5ZM4 15l4.5-4.5 4 4L15 12l5 5M15.5 9h.01',
  photo: 'M4 5h16v14H4V5ZM4 15l4.5-4.5 4 4L15 12l5 5M15.5 9h.01',
  redirect: 'M4 7h11a4 4 0 0 1 0 8H8M11 12l-3 3 3 3',
  mail: 'M3 6h18v12H3V6ZM3 7l9 6 9-6',
  pin: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 12l2-1.5-2-3.5-2.4.8-1.6-1L14.5 4h-5L9 6.8l-1.6 1L5 7 3 10.5 5 12l-2 1.5L5 17l2.4-.8 1.6 1 .5 2.8h5l.5-2.8 1.6-1 2.4.8 2-3.5-2-1.5Z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.5a6 6 0 0 1 3.5 5.5',
  history: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4M12 8v4.5l3 1.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.500 5.5 12 3Z',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  plus: 'M12 5v14M5 12h14',
  check: 'm5 12.5 4.5 4.5L19 7.500',
  x: 'M6 6l12 12M18 6 6 18',
  chevDown: 'm6 9 6 6 6-6',
  chevRight: 'm9 6 6 6-6 6',
  chevLeft: 'm15 6-6 6 6 6',
  up: 'm6 14 6-6 6 6',
  down: 'm6 10 6 6 6-6',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  copy: 'M9 9h11v11H9V9ZM5 15H4V4h11v1',
  eye: 'M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7-10-7-10-7ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 17v3h16v-3',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.500l4 4',
  alert: 'M12 3 2 20h20L12 3ZM12 10v4.500M12 17.500h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  lock: 'M6 11h12v9H6v-9ZM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  logout: 'M15 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  translate: 'M4 6h9M8.500 4v2M6 6c.5 3 2.500 5.500 6 7M11 6c-.5 3-2.500 5.500-6 7M13 20l4-9 4 9M14.500 17h5',
  text: 'M5 6h14M5 11h14M5 16h9',
  shield: 'M12 3 4.500 6v6c0 4.500 3 7.500 7.500 9 4.500-1.500 7.500-4.500 7.500-9V6L12 3ZM9 12l2 2 4-4',
  filter: 'M4 6h16M7 12h10M10 18h4',
  save: 'M5 4h11l3 3v13H5V4ZM8 4v5h7V4M8 20v-6h8v6',
  calendar: 'M4 6h16v14H4V6ZM4 10h16M8 3v4M16 3v4',
  bolt: 'M13 3 5 13.500h6L10 21l8-10.500h-6L13 3Z',
  star: 'm12 3.500 2.600 5.300 5.900.9-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.300-4.100 5.900-.9L12 3.500Z',
  undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3',
  columns: 'M4 5h16v14H4V5ZM12 5v14',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
};

export function icon(name, size = 18) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name] || ICONS.file);
  add(svg, path);
  return svg;
}

export function btn(label, { kind = '', ic = null, onClick = null, title = null, type = 'button', small = false, disabled = false } = {}) {
  const cls = ['btn', kind && `btn-${kind}`, small && 'btn-sm', !label && 'btn-icon'].filter(Boolean).join(' ');
  return h('button', { class: cls, type, onClick, title: title || (label ? null : undefined), 'aria-label': label ? null : title, disabled },
    ic ? icon(ic, small ? 15 : 17) : null, label || null);
}

// Run an async action from a button: the button shows it is working and cannot be pressed twice.
export async function busy(button, fn) {
  if (!button || button.classList.contains('is-busy')) return undefined;
  button.classList.add('is-busy');
  try {
    return await fn();
  } finally {
    button.classList.remove('is-busy');
  }
}

export function toast(message, kind = 'ok', ms = 3600) {
  const el = h('div', { class: `toast is-${kind}` }, icon(kind === 'bad' ? 'alert' : 'check', 17), h('span', null, message));
  add(document.getElementById('toasts'), el);
  setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 220); }, ms);
}

let overlays = 0;

export function modal({ title, body, actions = [], size = '', onClose = null, top = false }) {
  const prev = document.activeElement;
  const box = h('div', { class: `modal ${size ? `is-${size}` : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' });
  const overlay = h('div', { class: `overlay ${top ? 'is-top' : ''}` }, box);
  let closed = false;
  const close = (value) => {
    if (closed) return;
    closed = true;
    overlays--;
    overlay.remove();
    document.removeEventListener('keydown', onKey, true);
    if (prev && prev.focus) prev.focus();
    if (onClose) onClose(value);
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && overlay === document.body.lastElementChild) { e.stopPropagation(); close(); }
    if (e.key === 'Tab') {
      const f = [...box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  if (title) add(box, h('div', { class: 'modal-head' }, h('h3', null, title), btn('', { kind: 'ghost', ic: 'x', small: true, title: t('close'), onClick: () => close() })));
  add(box, h('div', { class: 'modal-body' }, body));
  if (actions.length) add(box, h('div', { class: 'modal-foot' }, actions.map((a) => (a instanceof Node ? a : btn(a.label, { kind: a.kind, onClick: (e) => a.onClick(close, e.currentTarget) })))));
  overlay.addEventListener('mousedown', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey, true);
  add(document.body, overlay);
  overlays++;
  const first = box.querySelector('[autofocus], input:not([type=hidden]), textarea, select') || box.querySelector('.modal-foot .btn-primary, .modal-foot .btn') || box.querySelector('button');
  if (first) setTimeout(() => first.focus(), 30);
  return { close, box };
}

export function confirmBox({ title, text, confirm = t('confirm'), danger = false, extra = null }) {
  return new Promise((resolve) => {
    let done = false;
    modal({
      title,
      body: h('div', { class: 'stack' }, text ? h('p', { class: 'muted' }, text) : null, extra),
      onClose: () => { if (!done) resolve(false); },
      actions: [
        { label: t('cancel'), onClick: (close) => close() },
        { label: confirm, kind: danger ? 'danger' : 'primary', onClick: (close) => { done = true; resolve(true); close(); } },
      ],
    });
  });
}

export const anyOverlay = () => overlays > 0;

// A dropdown anchored to a button. items: { label, ic, onClick, danger, on, href } | { sep: true } | { title } | Node
export function menu(anchor, items, { search = null, width = null } = {}) {
  document.querySelectorAll('.menu').forEach((m) => m.dispatchEvent(new Event('tc-close')));
  const el = h('div', { class: 'menu', role: 'menu' });
  if (width) el.style.minWidth = `${width}px`;
  const close = () => {
    el.remove();
    document.removeEventListener('mousedown', onDown, true);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', close);
    window.removeEventListener('hashchange', close);
  };
  const draw = (list) => {
    el.querySelectorAll('.menu-item, .menu-sep, .menu-title, .menu-empty').forEach((n) => n.remove());
    if (!list.length) add(el, h('div', { class: 'menu-title menu-empty' }, t('nothingFound')));
    for (const it of list) {
      if (it instanceof Node) add(el, it);
      else if (it.sep) add(el, h('div', { class: 'menu-sep' }));
      else if (it.title) add(el, h('div', { class: 'menu-title' }, it.title));
      else {
        add(el, h(it.href ? 'a' : 'button', {
          class: `menu-item ${it.danger ? 'is-danger' : ''} ${it.on ? 'is-on' : ''}`, type: it.href ? null : 'button', href: it.href || null, role: 'menuitem',
          onClick: () => { if (!it.keepOpen) close(); if (it.onClick) it.onClick(); },
        }, it.ic ? icon(it.ic, 16) : null, h('span', { class: 'grow truncate' }, it.label), it.hint ? h('span', { class: 'muted' }, it.hint) : null, it.on ? h('span', { class: 'tick' }, icon('check', 15)) : null));
      }
    }
  };
  if (search) {
    const input = h('input', { class: 'input', type: 'search', placeholder: t('search'), 'aria-label': t('search') });
    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(async () => draw(await search(input.value)), 160); });
    add(el, h('div', { class: 'menu-search' }, input));
    setTimeout(() => input.focus(), 20);
  }
  draw(items);
  const onDown = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) close(); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const list = [...el.querySelectorAll('.menu-item')];
      const i = list.indexOf(document.activeElement);
      (list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length] || list[0])?.focus();
    }
  };
  el.addEventListener('tc-close', close);
  add(document.body, el);
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth;
  const hgt = el.offsetHeight;
  el.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
  el.style.top = `${r.bottom + 6 + hgt > window.innerHeight - 8 ? Math.max(8, r.top - hgt - 6) : r.bottom + 6}px`;
  setTimeout(() => {
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', close);
    window.addEventListener('hashchange', close);
    if (!search) el.querySelector('.menu-item')?.focus();
  }, 0);
  return { close, redraw: draw };
}

export function debounce(fn, ms = 250) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
}

export const clone = (v) => (v == null ? v : structuredClone(v));

// Browsers differ in whether they know Georgian month names (Chrome prints English ones), so the
// Georgian forms are written out here and do not depend on the browser.
const KA_MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი'];
const KA_MONTHS_SHORT = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ'];

export function fmtDate(value, withTime = false) {
  if (!value) return '';
  const d = new Date(String(value).length === 10 ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(d.getTime())) return String(value);
  const timeZone = String(value).length === 10 ? 'UTC' : 'Asia/Tbilisi';
  if (lang() === 'ka') {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone })
      .formatToParts(d).map((x) => [x.type, x.value]));
    const m = Number(p.month) - 1;
    return withTime ? `${p.day} ${KA_MONTHS_SHORT[m]}. ${p.year}, ${p.hour}:${p.minute}` : `${p.day} ${KA_MONTHS[m]}, ${p.year}`;
  }
  const opts = withTime ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'long', year: 'numeric' };
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone }).format(d);
}

export function relTime(iso) {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return t('justNow');
  if (lang() === 'ka') {
    if (diff < 3600) return `${Math.round(diff / 60)} წუთის წინ`;
    if (diff < 86400) return `${Math.round(diff / 3600)} საათის წინ`;
    const days = Math.round(diff / 86400);
    if (days < 14) return days === 1 ? 'გუშინ' : `${days} დღის წინ`;
    return fmtDate(iso);
  }
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (diff < 3600) return rtf.format(-Math.round(diff / 60), 'minute');
  if (diff < 86400) return rtf.format(-Math.round(diff / 3600), 'hour');
  if (diff < 86400 * 14) return rtf.format(-Math.round(diff / 86400), 'day');
  return fmtDate(iso);
}

export function fmtBytes(n) {
  if (n == null) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function emptyState(ic, title, text, action = null) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon(ic, 24)), h('h4', null, title), text ? h('p', null, text) : null, action);
}

export function skeletonRows(n = 6) {
  return h('div', { class: 'card-body stack' }, Array.from({ length: n }, (_, i) => h('div', { class: 'skeleton', style: { width: `${90 - (i % 3) * 18}%` } })));
}
