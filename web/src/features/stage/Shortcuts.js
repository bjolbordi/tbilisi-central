import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { IconLink } from '../../components/IconLink.js';
import { PhoneLink } from '../../components/PhoneLink.js';
import { useSite } from '../../lib/site.js';

// Beside the square: where the centre is.
export function Visit() {
  const { t, venue } = useSite();
  return h('div', { className: 'visit' },
    h('small', null, t['ui.place']),
    h('b', null, venue.street),
    h('p', null, [venue.city, venue.postalCode].filter(Boolean).join(' · ')),
    h(IconLink, { href: venue.mapUrl, icon: 'fold' }, t['ui.onMap']),
    h(PhoneLink));
}

// Beside the shops: the categories chosen in the admin, each opening the shop list already filtered.
export function Browse({ onOpen }) {
  const site = useSite();
  return h('div', { className: 'browse' },
    h('small', null, site.t['ui.categories']),
    site.shortcuts.map((c) => h('button', { key: c.slug, 'data-open': 'shops', 'data-category': c.slug, onClick: () => onOpen('shops', c.slug) },
      c.img ? h('img', { alt: '', src: c.img }) : null, h(Icon, { id: c.icon }), c.label)));
}

// Beside the station: the railway's own timetable, tickets and hotline.
export function Pass() {
  const { t, railway } = useSite();
  return h('div', { className: 'pass' },
    h('small', null, railway.operator),
    h(IconLink, { href: railway.timetableUrl, icon: 'clock' }, t['rail.timetableShort']),
    h(IconLink, { href: railway.ticketsUrl, icon: 'ticket' }, t['rail.tickets']),
    railway.hotline ? h(IconLink, { href: `tel:${railway.hotline}`, icon: 'phone' }, `${t['rail.hotline']} · ${railway.hotline}`) : null);
}
