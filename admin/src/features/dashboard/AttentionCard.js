import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { EmptyState } from '../../components/EmptyState.js';
import { t } from '../../lib/i18n.js';
import { hashFor } from '../../lib/router.js';
import { cx } from '../../lib/cx.js';

// Where each kind of problem is best looked at: a list already filtered to the records it is about.
const WHERE = {
  unverified: ['c/tenants', { 'f.verification.verified': '0' }],
  hoursUnknown: ['c/tenants', { 'f.hoursMode': 'unknown' }],
  noLogo: ['c/tenants', { 'f.noLogo': '1' }],
  altMissing: ['c/media', { 'f.noAlt': '1' }],
  expired: ['c/notices', {}],
};

// What needs a look, grouped by reason. A group without a list of its own opens its first record.
export function AttentionCard({ groups }) {
  return h('section', { className: 'card span-8' },
    h('div', { className: 'card-head' }, h(Icon, { name: 'alert', size: 17 }), h('h3', null, t('needsAttention'))),
    h('div', { style: { padding: '6px' } },
      groups.length ? null : h(EmptyState, { icon: 'check', title: t('allGood'), text: t('allGoodText') }),
      groups.map((g) => {
        const where = WHERE[g.code];
        const first = g.items[0];
        const href = where ? hashFor(where[0], where[1]) : first ? `#/c/${first.collection}/${first.id}` : '#/';
        return h('a', { key: g.code, className: 'attn', href },
          h('span', { className: cx('attn-n', ['expired', 'reviewDue'].includes(g.code) && 'is-bad') }, g.count),
          h('span', { className: 'grow' }, h('b', null, t(`attn.${g.code}`)),
            h('div', { className: 'muted truncate', style: { fontSize: '12.5px' } }, g.items.map((i) => i.title).join(', '), g.count > g.items.length ? ' ...' : '')),
          h(Icon, { name: 'chevRight', size: 16 }));
      })));
}
