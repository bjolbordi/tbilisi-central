import { createElement as h, Fragment } from 'react';
import { IconLink } from '../../components/IconLink.js';
import { useSite } from '../../lib/site.js';

export function CreditsPanel() {
  const { t, credits } = useSite();
  return h(Fragment, null,
    credits.intro ? h('p', null, credits.intro) : null,
    h(IconLink, { href: credits.original, icon: 'photo' }, t['gallery.original']),
    credits.items.map((c, i) => h('p', { key: i }, c.source, h('br'), c.license)));
}
