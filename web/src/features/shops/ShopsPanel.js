import { createElement as h, Fragment, useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.js';
import { Notices } from '../../components/Notices.js';
import { useSite } from '../../lib/site.js';
import { fill } from '../../lib/text.js';
import { ShopCard } from './ShopCard.js';

// Scrolls the panel so that the card starts right under the title bar, which stays in place above it.
function keepInView(card) {
  const panel = card.closest('dialog');
  panel.scrollTop += card.getBoundingClientRect().top - panel.querySelector('.bar').getBoundingClientRect().bottom - 8;
}

// The shop list: search by name, filter by category, open one card at a time.
// The category and the open card are part of the address (`category`, `slug`); a change is
// reported through `onRefine`. The search words stay here: they are not part of the address.
export function ShopsPanel({ category, slug, onRefine }) {
  const site = useSite();
  const { t, tenants } = site;
  const [term, setTerm] = useState('');
  const list = useRef(null);

  const words = term.toLowerCase().trim();
  const rows = tenants.filter((shop) => (!category || category === shop.category) && shop.search.includes(words));

  // Opened at a shop's own address: bring its card into view and put the focus on it.
  useEffect(() => {
    const card = list.current.querySelector('details[open]');
    if (!card) return;
    // In the middle if the whole card fits under the title bar; if not (a phone on its side), its top.
    const panel = card.closest('dialog');
    const room = panel.clientHeight - 2 * panel.querySelector('.bar').offsetHeight;
    if (card.offsetHeight < room) card.scrollIntoView({ block: 'center' }); else keepInView(card);
    card.querySelector('summary').focus({ preventScroll: true });
  }, []);

  // <details> opens and closes by itself; this keeps one card open at a time and reports which.
  const onToggle = (e) => {
    const card = e.currentTarget;
    if (card.open) {
      const before = card.getBoundingClientRect().top;
      for (const other of list.current.querySelectorAll('details[open]')) if (other !== card) other.open = false;
      // A tall card closing above would pull this one out from under the finger: hold it where it was.
      const moved = card.getBoundingClientRect().top - before;
      if (moved) card.closest('dialog').scrollTop += moved;
    }
    const now = list.current.querySelector('details[open]');
    onRefine({ category, slug: now ? now.dataset.slug : '' });
  };

  // Step through the categories with the arrow keys, also on browsers that open a picker on Down.
  const onSelectKey = (e) => {
    const el = e.currentTarget;
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (CSS.supports('selector(:open)') && el.matches(':open')) return;
    const to = { ArrowDown: el.selectedIndex + 1, ArrowUp: el.selectedIndex - 1, Home: 0, End: el.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onRefine({ category: el.options[Math.max(0, Math.min(el.length - 1, to))].value, slug: '' });
  };

  return h(Fragment, null,
    h('label', { className: 'field' },
      h(Icon, { id: 'search' }),
      h('input', { type: 'search', 'data-autofocus': '', placeholder: t['shops.placeholder'], 'aria-label': t['shops.searchLabel'], value: term,
        onChange: (e) => { setTerm(e.target.value); onRefine({ category, slug: '' }); } })),
    h('label', { className: 'field' },
      h(Icon, { id: 'bag' }),
      h('select', { 'aria-label': t['shops.category'], value: category, onChange: (e) => onRefine({ category: e.target.value, slug: '' }), onKeyDown: onSelectKey },
        h('option', { value: '' }, t['shops.allCategories']),
        site.categories.map((c) => h('option', { key: c.slug, value: c.slug }, c.name))),
      h(Icon, { id: 'chevron' })),
    h(Notices, { place: 'directory' }),
    tenants.length ? h('p', null, site.directory.confirmedOnly ? t['shops.noteVerified'] : t['shops.note']) : null,
    h('output', { 'aria-live': 'polite' }, tenants.length ? fill(t['shops.found'], { count: rows.length }) : ''),
    h('div', { id: 'results', ref: list },
      rows.length
        ? rows.map((shop) => h(ShopCard, { key: shop.slug, shop, open: shop.slug === slug, onToggle }))
        : h('p', null, tenants.length ? t['shops.none'] : t['shops.pending'])));
}
