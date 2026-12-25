import { createElement as h, Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon.js';
import { stopHere } from './Modal.js';
import { useLatest } from '../hooks/useLatest.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { enterOverlay, leaveOverlay } from '../lib/overlays.js';
import { t } from '../lib/i18n.js';
import { cx } from '../lib/cx.js';

// Only one menu is open at a time: a menu that opens closes the one before it.
const openMenus = new Set();

// Where the menu goes: under its button, or above it when there is no room below, and never off
// the side of the window.
function place(anchor, el) {
  const r = anchor.getBoundingClientRect();
  const w = el.offsetWidth;
  const hgt = el.offsetHeight;
  return {
    left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)),
    top: r.bottom + 6 + hgt > window.innerHeight - 8 ? Math.max(8, r.top - hgt - 6) : r.bottom + 6,
  };
}

function MenuEntry({ item, onClose }) {
  if (item.sep) return h('div', { className: 'menu-sep' });
  if (item.title) return h('div', { className: 'menu-title' }, item.title);
  const onClick = () => {
    if (!item.keepOpen) onClose();
    if (item.onClick) item.onClick();
  };
  return h(item.href ? 'a' : 'button', {
    className: cx('menu-item', item.danger && 'is-danger', item.on && 'is-on'), type: item.href ? undefined : 'button', href: item.href || undefined, role: 'menuitem', onClick,
  },
  item.ic ? h(Icon, { name: item.ic, size: 16 }) : null,
  h('span', { className: 'grow truncate' }, item.label),
  item.hint ? h('span', { className: 'muted' }, item.hint) : null,
  item.on ? h('span', { className: 'tick' }, h(Icon, { name: 'check', size: 15 })) : null);
}

// A dropdown list anchored to the element that opened it.
//   items: { label, ic, hint, on, danger, href, onClick, keepOpen } | { sep: true } | { title }
//   search: async (text) => items. Adds a search box on top; the list follows what is typed.
// Closes on a choice, Escape (focus goes back to the anchor), a click elsewhere, a window resize
// or a change of address. The arrow keys walk the items.
export function Menu({ anchor, items, onClose, width = null, search = null }) {
  const ref = useRef(null);
  const inputRef = useRef(null);
  const close = useLatest(onClose);
  const [list, setList] = useState(items);
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => { setPos(place(anchor, ref.current)); }, [anchor]);

  useEffect(() => {
    const el = ref.current;
    const token = enterOverlay('menu');
    const shut = () => close.current();
    for (const other of openMenus) other();
    openMenus.add(shut);
    const onDown = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) shut(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); shut(); anchor.focus(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = [...el.querySelectorAll('.menu-item')];
        const i = all.indexOf(document.activeElement);
        (all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length] || all[0])?.focus();
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', shut);
    window.addEventListener('hashchange', shut);
    const timer = setTimeout(() => (search ? inputRef.current : el.querySelector('.menu-item'))?.focus(), search ? 20 : 0);
    return () => {
      clearTimeout(timer);
      openMenus.delete(shut);
      leaveOverlay(token);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', shut);
      window.removeEventListener('hashchange', shut);
    };
    // `search` only decides where the focus starts; a new function for it is no reason to start over.
  }, [anchor, close]);

  const runSearch = useDebounced(async (text) => setList(await search(text)), 160);
  // A choice hands the focus back to the button that opened the menu, so whatever the choice
  // opens next (a dialog, a drawer) knows where to return it when it closes.
  const choose = () => { anchor.focus(); onClose(); };

  const style = { ...(width ? { minWidth: `${width}px` } : null), ...(pos ? { left: `${pos.left}px`, top: `${pos.top}px` } : null) };
  return createPortal(
    h('div', { ref, className: 'menu', role: 'menu', style, onClick: stopHere },
      search ? h('div', { className: 'menu-search' },
        h('input', { ref: inputRef, className: 'input', type: 'search', placeholder: t('search'), 'aria-label': t('search'), onChange: (e) => runSearch(e.target.value) })) : null,
      list.length ? null : h('div', { className: 'menu-title menu-empty' }, t('nothingFound')),
      list.map((item, i) => h(MenuEntry, { key: i, item, onClose: choose }))),
    document.body);
}

// A button with a menu. The child is a function that draws the button and is given the handler
// that opens the menu: (open) => h(Button, { onClick: open }, ...).
// `items` may be a list, or a function that makes the list when the menu opens (it may be async,
// to ask the server first).
export function Dropdown({ items, width = null, search = null, children }) {
  const [menu, setMenu] = useState(null);
  const turn = useRef(0);
  const open = async (e) => {
    const anchor = e.currentTarget;
    const list = typeof items === 'function' ? await items() : items;
    setMenu({ anchor, list, turn: ++turn.current });
  };
  return h(Fragment, null,
    children(open),
    menu ? h(Menu, { key: menu.turn, anchor: menu.anchor, items: menu.list, width, search, onClose: () => setMenu(null) }) : null);
}
