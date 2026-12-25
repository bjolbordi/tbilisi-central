import { createElement as h, Fragment } from 'react';
import { Icon } from '../../components/Icon.js';
import { IconLink } from '../../components/IconLink.js';
import { Notices } from '../../components/Notices.js';
import { PhoneLink } from '../../components/PhoneLink.js';
import { useSite } from '../../lib/site.js';
import { cssUrl } from '../../lib/text.js';

// Address, phone, e-mail and opening hours of the centre.
export function ContactPanel() {
  const site = useSite();
  const { t, venue, hours } = site;
  const photo = site.scenes[0]?.img;
  return h(Fragment, null,
    h('div', { className: 'addressArt', style: photo ? { backgroundImage: `linear-gradient(90deg,#07293ee8,#08283644),${cssUrl(photo.src)}` } : undefined },
      h(Icon, { id: 'pin' }), h('b', null, venue.city), h('span', null, venue.street)),
    h(Notices, { place: 'getting-here' }),
    h(IconLink, { href: venue.mapUrl, icon: 'pin' }, venue.address),
    h(PhoneLink, null),
    venue.email ? h(IconLink, { href: `mailto:${venue.email}`, icon: 'mail' }, venue.email) : null,
    h(IconLink, { href: venue.facebookUrl, icon: 'fb' }, 'Facebook'),
    // Hours that the centre has not confirmed carry a line saying so.
    hours ? h('p', null, hours.text, hours.verified ? null : h('br'), hours.verified ? null : t['contact.hoursUnverified']) : null);
}
