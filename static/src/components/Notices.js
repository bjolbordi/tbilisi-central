import { createElement as h } from 'react';
import { noticesFor, useSite } from '../lib/site.js';

export function Notices({ place }) {
  const site = useSite();
  return noticesFor(site, place).map((notice, i) => h('p', { className: 'notice', key: i },
    notice.text,
    notice.source ? h('br') : null,
    notice.source ? h('small', null, notice.source) : null));
}
