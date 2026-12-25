import { createElement as h } from 'react';
import { IconLink } from '../../components/IconLink.js';
import { useSite } from '../../lib/site.js';

// Beside the station: the railway's own timetable, tickets and hotline as the rows of a board hung
// over the platform. It lists the services, never train times: the site does not have those.
export function PlatformBoard() {
  const { t, railway } = useSite();
  const row = (i, href, icon, children) => h(IconLink, { href, icon, style: { '--i': i } }, children);
  return h('div', { className: 'pass board' },
    h('i', { className: 'rods', 'aria-hidden': 'true' }),
    h('small', null, railway.operator),
    h('div', { className: 'rows' },
      row(0, railway.timetableUrl, 'clock', h('span', null, t['rail.timetableShort'])),
      row(1, railway.ticketsUrl, 'ticket', h('span', null, t['rail.tickets'])),
      railway.hotline ? row(2, `tel:${railway.hotline}`, 'phone', [
        h('span', { key: 'name' }, t['rail.hotline'], h('span', { className: 'sr' }, ' · ')),
        h('b', { key: 'number' }, railway.hotline)]) : null),
    h('i', { className: 'platform', 'aria-hidden': 'true' }));
}
