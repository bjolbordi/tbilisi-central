import { createElement as h } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { Icon } from '../../components/Icon.js';
import { t } from '../../lib/i18n.js';
import { fmtDate, relTime } from '../../lib/format.js';

// Work that is saved but not on the site yet, and what is scheduled to be published by itself.
export function DraftsCard({ drafts, scheduled }) {
  const { schema } = useSession();
  return h('section', { className: 'card span-6' },
    h('div', { className: 'card-head' }, h(Icon, { name: 'edit', size: 17 }), h('h3', null, t('drafts'))),
    drafts.length
      ? h('ul', { className: 'card-list' }, drafts.map((it) => h('li', { key: `${it.collection}:${it.id}` },
        h('a', { href: `#/c/${it.collection}/${it.id}` },
          h(Icon, { name: schema.collections[it.collection]?.icon, size: 16 }),
          h('span', { className: 'grow truncate' }, it.title || t('untitled')),
          h('span', { className: 'muted', style: { fontSize: '12px' } }, relTime(it.updatedAt))))))
      : h('div', { className: 'card-body muted' }, t('noDrafts')),
    scheduled.length ? h('div', { className: 'card-foot' },
      h('b', { style: { fontSize: '13px' } }, t('scheduled')),
      scheduled.map((it) => h('a', { key: `${it.collection}:${it.id}`, className: 'row', style: { marginTop: '6px', textDecoration: 'none' }, href: `#/c/${it.collection}/${it.id}` },
        h(Icon, { name: 'calendar', size: 15 }), h('span', { className: 'grow truncate' }, it.title), h('span', { className: 'muted' }, fmtDate(it.publishAt, true))))) : null);
}
