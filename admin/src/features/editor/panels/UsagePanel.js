import { createElement as h } from 'react';
import { useSession } from '../../../app/SessionProvider.js';
import { Icon } from '../../../components/Icon.js';
import { useLoader } from '../../../hooks/useLoader.js';
import { get } from '../../../lib/api.js';
import { t } from '../../../lib/i18n.js';
import { Panel } from './Panel.js';

// Where this record is used: the records and single pages that point to it (a photo's tenants, a
// category's tenants). The first twelve are listed.
export function UsagePanel({ url }) {
  const { schema } = useSession();
  const { data, error } = useLoader(() => get(url), [url]);
  let body;
  if (error) body = h('div', { className: 'muted' }, '·');
  else if (!data) body = h('div', { className: 'muted' }, '...');
  else if (!data.items.length) body = h('div', { className: 'muted' }, t('notUsed'));
  else {
    body = h('div', null, h('ul', { className: 'checklist' },
      data.items.slice(0, 12).map((r) => h('li', { key: r.global ? `g:${r.global}` : `${r.collection}:${r.id}` },
        h('span', { className: 'muted' }, h(Icon, { name: r.global ? 'gear' : schema.collections[r.collection]?.icon || 'file', size: 14 })),
        h('a', { href: r.global ? `#/g/${r.global}` : `#/c/${r.collection}/${r.id}` }, r.title || t('untitled')))),
      data.items.length > 12 ? h('li', { className: 'muted' }, t('andMore', { n: data.items.length - 12 })) : null));
  }
  return h(Panel, { title: t('usedIn') }, body);
}
