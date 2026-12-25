import { createElement as h } from 'react';
import { IconLink } from '../../components/IconLink.js';
import { PhoneLink } from '../../components/PhoneLink.js';
import { useSite } from '../../lib/site.js';

// Beside the square: the address as the tiers of the station tower, each narrower than the one above.
export function Address() {
  const { t, venue } = useSite();
  return h('div', { className: 'visit tiers' },
    h('div', { className: 'tier' },
      h('small', null, t['ui.place']),
      h('b', null, venue.street),
      h('p', null, [venue.city, venue.postalCode].filter(Boolean).join(' · '))),
    h('div', { className: 'tier' }, h(IconLink, { href: venue.mapUrl, icon: 'fold' }, t['ui.onMap'])),
    venue.phone ? h('div', { className: 'tier' }, h(PhoneLink)) : null);
}
