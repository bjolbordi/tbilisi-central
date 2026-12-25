import { t, L } from '../lib/i18n.js';

// The sections this person may open, grouped as in the sidebar. Collections and globals come
// from the schema; the pages built into the admin are added to the groups they belong to.
// A section the person may not read (visitor messages for a viewer or a translator) is left out.
export function navGroups(schema) {
  const groups = schema.sidebar.map((g) => ({ key: g.key, label: L(g.label), items: [] }));
  const byKey = Object.fromEntries(groups.map((g) => [g.key, g]));
  for (const d of Object.values(schema.collections)) {
    if (schema.permissions.collections[d.slug]?.read === false) continue;
    byKey[d.group]?.items.push({ href: `#/c/${d.slug}`, label: L(d.label), ic: d.icon, match: `c/${d.slug}`, slug: d.slug });
  }
  for (const d of Object.values(schema.globals)) byKey[d.group]?.items.push({ href: `#/g/${d.slug}`, label: L(d.label), ic: d.icon, match: `g/${d.slug}` });
  byKey.content.items.push({ href: '#/translations', label: t('translations'), ic: 'translate', match: 'translations' });
  if (schema.permissions.strings) byKey.content.items.push({ href: '#/strings', label: t('strings'), ic: 'text', match: 'strings' });
  if (schema.permissions.users) byKey.system.items.push({ href: '#/users', label: t('users'), ic: 'users', match: 'users' });
  if (schema.permissions.audit) byKey.system.items.push({ href: '#/audit', label: t('audit'), ic: 'history', match: 'audit' });
  return groups.filter((g) => g.items.length);
}

// The same sections as one flat list for quick find, plus the two pages that have no group.
export function quickFindPages(schema) {
  return navGroups(schema).flatMap((g) => g.items.map((it) => ({ label: it.label, hint: g.label, ic: it.ic, href: it.href })))
    .concat([{ label: t('dashboard'), hint: '', ic: 'home', href: '#/' }, { label: t('account'), hint: '', ic: 'users', href: '#/account' }]);
}
