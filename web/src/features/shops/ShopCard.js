import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { IconLink } from '../../components/IconLink.js';
import { PhoneLink } from '../../components/PhoneLink.js';
import { useSite } from '../../lib/site.js';
import { fileStem, initials } from '../../lib/text.js';

// One shop. Every value is a field of the tenant record in the admin; a value that is not allowed
// out yet (an unconfirmed floor, a phone without a sufficient source) simply is not in the data.
export function ShopCard({ shop, open, onToggle }) {
  const site = useSite();
  const { t } = site;
  // "Floor · 3", then the note about where to find the shop, each only when it is on record.
  const place = shop.floor || shop.note
    ? h('p', null,
      shop.floor ? `${t['shop.floor']} · ` : null,
      shop.floor ? h('b', null, shop.floor) : null,
      shop.floor && shop.note ? h('br') : null,
      shop.note || null)
    : null;
  return h('details', { 'data-slug': shop.slug, open, onToggle },
    h('summary', null,
      h('span', { className: 'logo', 'data-file': shop.logo ? fileStem(shop.logo.src) : '' },
        shop.logo
          ? h('img', { src: shop.logo.src, alt: '' })
          // No logo on record yet: the tile carries the first letters of the name instead of standing empty.
          : h('b', { className: 'mono', 'aria-hidden': 'true' }, initials(shop.title))),
      h('span', null, shop.title, h('em', null, shop.kind || '')),
      h(Icon, { id: 'chevron' })),
    h('div', { className: 'record' },
      place,
      h('p', null, shop.hours || t['shop.hoursUnknown']),
      shop.phone ? h(IconLink, { href: shop.phone.href, icon: 'phone' }, shop.phone.label) : null,
      shop.email ? h(IconLink, { href: `mailto:${shop.email}`, icon: 'mail' }, shop.email) : null,
      h(IconLink, { href: shop.url, icon: 'bag' }, t['shop.brandPage']),
      h(IconLink, { href: site.centreMapUrl, icon: 'fold' }, t['shop.centreMap']),
      h(PhoneLink, { label: t['shop.centrePhone'] })));
}
