import { createElement as h } from 'react';
import { Button } from '../../../components/Button.js';
import { Icon } from '../../../components/Icon.js';
import { NoticeBox } from '../../../components/NoticeBox.js';
import { StatusPill } from '../../../components/StatusPill.js';
import { t } from '../../../lib/i18n.js';
import { fmtDate, relTime } from '../../../lib/format.js';
import { Panel } from './Panel.js';

// Is the public site served from this same address? Then its pages are not linked from here:
// the admin's own protections would refuse to show them inside it.
const sameOrigin = (siteUrl) => { try { return new URL(siteUrl).origin === location.origin; } catch { return true; } };

// The record's addresses on the site, one per language it is available in. They are links only
// when the page is really there for visitors.
function SiteAddresses({ doc, route, config }) {
  const shown = (doc.availableLocales || config.locales).filter((l) => config.locales.includes(l));
  const ownSite = sameOrigin(config.siteUrl);
  return h('div', null,
    h('div', { className: 'muted', style: { fontSize: '12px', marginBottom: '4px' } }, t('siteAddress')),
    shown.map((l) => {
      const p = route.replace('{locale}', l).replace('{slug}', doc.slug);
      return doc.isPublic && !ownSite
        ? h('a', { key: l, className: 'row mono', href: config.siteUrl + p, target: '_blank', rel: 'noopener' }, h(Icon, { name: 'external', size: 13 }), h('span', { className: 'truncate' }, p))
        : h('div', { key: l, className: 'mono truncate', title: p }, p);
    }));
}

// Where the record stands: its status, who changed it last and when, a planned publication, and
// its address on the site.
//   route: the address pattern of the collection, or null    onSchedule(): open the scheduling dialog
export function StatusPanel({ doc, def, trashed, perms, route, config, onSchedule }) {
  const rows = [
    def.drafts ? [t('col.status'), h(StatusPill, { item: doc, def })] : null,
    doc.updatedAt ? [t('updatedWhen'), h('span', { title: fmtDate(doc.updatedAt, true) }, relTime(doc.updatedAt))] : null,
    doc.updatedBy ? [t('updatedBy'), doc.updatedBy] : null,
    def.drafts && doc.publishedAt ? [t('publishedWhen'), fmtDate(doc.publishedAt, true)] : null,
  ].filter(Boolean);
  const extra = [
    // Published, yet not on the site: the rule for going public (a confirmed tenant) is not met.
    def.drafts && def.public && doc.status === 'published' && !doc.isPublic
      ? h(NoticeBox, { key: 'rule', kind: 'warn', icon: 'alert' }, h('span', null, t('publicRule'))) : null,
    doc.publishAt && !trashed
      ? h(NoticeBox, { key: 'plan', icon: 'calendar' }, h('span', { className: 'grow' }, t('scheduledFor', { date: fmtDate(doc.publishAt, true) })),
        perms.publish ? h(Button, { small: true, onClick: onSchedule }, t('change')) : null) : null,
    route && doc.slug && (!def.drafts || doc.status === 'published') ? h(SiteAddresses, { key: 'site', doc, route, config }) : null,
  ].filter(Boolean);
  return h(Panel, { title: t('statusPanel') },
    h('dl', { className: 'kv' }, rows.map(([label, value]) => [h('dt', { key: `${label}:t` }, label), h('dd', { key: `${label}:d` }, value)])),
    extra.length ? h('div', { className: 'stack', style: { gap: '10px', marginTop: '12px' } }, extra) : null);
}
