import { createElement as h, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from './SessionProvider.js';
import { useRouter } from './RouterProvider.js';
import { quickFindPages } from './navItems.js';
import { ModalFrame } from '../components/Modal.js';
import { Icon } from '../components/Icon.js';
import { useDebounced } from '../hooks/useDebounced.js';
import { useLatest } from '../hooks/useLatest.js';
import { get } from '../lib/api.js';
import { t, L } from '../lib/i18n.js';
import { cx } from '../lib/cx.js';

const MOST = 14;

// Jump to a record or a section by typing part of its name (Cmd+K). Records found by the server
// come first, then the admin's own pages. Up and Down move, Enter opens, Escape closes.
export function QuickFind({ onClose }) {
  const { schema } = useSession();
  const { navigate } = useRouter();
  const pages = useMemo(() => quickFindPages(schema), [schema]);
  const [text, setText] = useState('');
  const [items, setItems] = useState(() => pages.slice(0, MOST));
  const [active, setActive] = useState(0);
  const listRef = useRef(null);
  const typed = useLatest(text);

  const search = useDebounced(async (value) => {
    const q = value.trim();
    const lower = q.toLowerCase();
    const matching = pages.filter((p) => !q || p.label.toLowerCase().includes(lower));
    let found = [];
    if (q.length >= 2) {
      try {
        const res = await get(`/search?q=${encodeURIComponent(q)}`);
        found = res.items.map((r) => {
          const def = schema.collections[r.collection];
          return { label: r.title || t('untitled'), hint: L(def?.singular), ic: def?.icon, href: `#/c/${r.collection}/${r.id}` };
        });
      } catch { /* shown as no results */ }
    }
    if (typed.current.trim() !== q) return;   // the person typed on while the server was answering
    setItems([...found, ...matching].slice(0, MOST));
    setActive(0);
  }, 140);

  useEffect(() => { listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active, items]);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(items.length, 1));
    }
    if (e.key === 'Enter' && items[active]) {
      e.preventDefault();
      navigate(items[active].href);
      onClose();
    }
  };

  return h(ModalFrame, { top: true, size: 'mid', onClose },
    h('div', { className: 'find-wrap' },
      h(Icon, { name: 'search', size: 18 }),
      h('input', {
        className: 'find-input', type: 'search', value: text, placeholder: t('quickFindHint'), 'aria-label': t('quickFind'), autoFocus: true,
        onChange: (e) => { setText(e.target.value); search(e.target.value); }, onKeyDown,
      })),
    h('div', { ref: listRef, className: 'find-list', role: 'listbox' },
      items.length ? items.map((it, i) => h('a', { key: it.href, className: cx('menu-item', i === active && 'is-active'), href: it.href, role: 'option', 'aria-selected': i === active, onClick: onClose },
        h(Icon, { name: it.ic || 'file', size: 16 }), h('span', { className: 'grow truncate' }, it.label), h('span', { className: 'muted' }, it.hint || '')))
        : h('div', { className: 'menu-title' }, t('nothingFound'))),
    h('div', { className: 'find-hint' }, t('quickFindKeys')));
}
