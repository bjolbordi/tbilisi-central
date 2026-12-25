import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { useSite } from '../../lib/site.js';
import { signs } from '../header/signs.js';

// Beside the shops: the categories chosen in the admin as a row of shop fronts under the canopy of
// the station. Scrolling in lowers the canopy and rolls the shutters up; a front lights up when it
// is pointed at. Each opens the shop list already filtered, the step below them opens all of it.
export function ShopFronts({ onOpen }) {
  const site = useSite();
  const { t } = site;
  const count = (slug) => site.categories.find((c) => c.slug === slug)?.count;
  // The numbers come from a list that is still to be confirmed, and the block says so.
  const note = site.tenants.length ? signs(site).shops.note : '';
  return h('div', { className: 'browse fronts' },
    h('div', { className: 'fascia' }, h('small', null, t['ui.categories']), note ? h('em', null, note) : null),
    h('div', { className: 'bays', style: { '--bays': site.shortcuts.length } },
      site.shortcuts.map((c, i) => h('button', { key: c.slug, className: 'bay', style: { '--i': i }, 'data-open': 'shops', 'data-category': c.slug, onClick: () => onOpen('shops', c.slug) },
        h('span', { className: 'room', 'aria-hidden': 'true' },
          c.img ? h('img', { alt: '', src: c.img }) : null,
          h('i', { className: 'lamps' }),
          h('i', { className: 'shutter' })),
        h('span', { className: 'canopy', 'aria-hidden': 'true' }),
        h('span', { className: 'sill' },
          h(Icon, { id: c.icon }),
          h('span', { className: 'name' }, c.label),
          count(c.slug) ? h('span', { className: 'count', title: t['nav.sign.shops'] }, count(c.slug)) : null)))),
    h('button', { className: 'step', 'data-open': 'shops', onClick: () => onOpen('shops') },
      h('span', null, t['shops.allCategories']), h(Icon, { id: 'arrow' })));
}
