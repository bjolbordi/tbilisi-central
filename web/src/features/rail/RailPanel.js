import { createElement as h, Fragment } from 'react';
import { IconLink } from '../../components/IconLink.js';
import { Notices } from '../../components/Notices.js';
import { useSite } from '../../lib/site.js';

// The station: the railway's own pages for the timetable and tickets, and how to reach it.
export function RailPanel() {
  const site = useSite();
  const { t, railway } = site;
  const photo = site.scenes.find((sc) => sc.key === 'station')?.img;
  return h(Fragment, null,
    photo ? h('img', { src: photo.src, alt: photo.alt || photo.caption || '' }) : null,
    h(Notices, { place: 'station' }),
    h('p', null, t['rail.text']),
    h(IconLink, { href: railway.timetableUrl, icon: 'clock' }, t['rail.timetable']),
    h(IconLink, { href: railway.ticketsUrl, icon: 'ticket' }, t['rail.tickets']),
    railway.email ? h(IconLink, { href: `mailto:${railway.email}`, icon: 'mail' }, railway.email) : null,
    railway.hotline ? h(IconLink, { href: `tel:${railway.hotline}`, icon: 'phone' }, `${t['rail.hotline']} · ${railway.hotline}`) : null,
    h(IconLink, { href: site.venue.mapUrl, icon: 'pin' }, t['rail.map']));
}
