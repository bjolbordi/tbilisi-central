import { createElement as h } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { t, L } from '../../lib/i18n.js';

const SHOWN = ['tenants', 'notices', 'posts', 'galleries', 'pages', 'media'];

// One tile per main section: how many records it has and, for public ones, how many are on the site.
export function Tiles({ counts }) {
  const { schema } = useSession();
  return h('div', { className: 'tiles' }, SHOWN.filter((c) => schema.collections[c]).map((c) => {
    const def = schema.collections[c];
    const n = counts[c] || { total: 0, live: 0 };
    return h('a', { key: c, className: 'tile', href: `#/c/${c}` },
      h('b', null, n.total),
      h('span', null, L(def.label)),
      def.public ? h('small', { className: n.live ? '' : 'is-zero' }, t('onSite', { n: n.live })) : null);
  }));
}
