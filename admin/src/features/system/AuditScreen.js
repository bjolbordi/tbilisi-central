import { createElement as h, Fragment, useEffect, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useRouter } from '../../app/RouterProvider.js';
import { PageHead } from '../../components/PageHead.js';
import { PageError } from '../../components/PageError.js';
import { Button } from '../../components/Button.js';
import { SearchBox } from '../../components/SearchBox.js';
import { FilterChip } from '../../components/FilterChip.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { Table } from '../../components/Table.js';
import { Pager } from '../../components/Pager.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { get, qs, forbidden } from '../../lib/api.js';
import { t, L, apiErrorText } from '../../lib/i18n.js';
import { fmtDate, relTime, actionVerb } from '../../lib/format.js';
import { hashFor } from '../../lib/router.js';

const LIMIT = 50;

// What a log line is about, from its "kind:ref" target: where it leads (null when there is
// nowhere to go: a destroyed record, a page this person cannot open) and what kind of thing it is.
function targetLink(schema, a) {
  const [kind, ref] = String(a.target || '').split(':');
  if (!ref || a.action === 'destroy') return null;
  if (kind === 'global') return ref === 'strings' ? '#/strings' : schema.globals[ref] ? `#/g/${ref}` : null;
  if (kind === 'user') return schema.permissions.users ? '#/users' : null;
  return schema.collections[kind] ? `#/c/${kind}/${ref}` : null;
}
function targetName(schema, a) {
  const [kind, ref] = String(a.target || '').split(':');
  if (kind === 'global') return ref === 'strings' ? t('strings') : L(schema.globals[ref]?.label) || ref;
  if (kind === 'user') return t('users');
  return L(schema.collections[kind]?.singular) || '';
}

function AuditRow({ entry, schema }) {
  const href = targetLink(schema, entry);
  const d = entry.detail;
  const changed = d?.changed?.length ? d.changed.slice(0, 8).join(', ') + (d.changed.length > 8 ? ' ...' : '') : '';
  const extra = [changed, d?.role ? t(`role.${d.role}`) : '', d?.at ? fmtDate(d.at, true) : '', d?.code || ''].filter(Boolean).join(' · ');
  return h('tr', { style: { cursor: 'default' } },
    h('td', { className: 'nowrap' }, h('span', { title: relTime(entry.at) }, fmtDate(entry.at, true))),
    h('td', null, entry.userName || 'system'),
    h('td', null, actionVerb(entry.action)),
    h('td', null, h('div', { className: 'muted', style: { fontSize: '12px' } }, targetName(schema, entry)),
      href ? h('a', { href }, entry.title || entry.target) : h('span', null, entry.title || '')),
    h('td', { className: 'muted mono', style: { maxWidth: '320px', whiteSpace: 'normal', wordBreak: 'break-word' } }, extra));
}

// The change log: who did what and when, with search and filters by action and by person.
export function AuditScreen({ query }) {
  const { schema } = useSession();
  const { replaceSilently } = useRouter();
  const allowed = !!schema.permissions.audit;
  const [criteria, setCriteria] = useState(() => ({ q: query.q || '', action: query.action || '', user: query.user || '', page: Number(query.page) || 1 }));
  const [text, setText] = useState(criteria.q);
  useDocumentTitle(t('audit'));

  useEffect(() => {
    if (allowed) replaceSilently(hashFor('audit', { q: criteria.q, action: criteria.action, user: criteria.user, page: criteria.page > 1 ? criteria.page : '' }));
  }, [allowed, replaceSilently, criteria]);
  const { data, error } = useLoader(() => get(`/audit${qs({ ...criteria, limit: LIMIT })}`), [criteria], { enabled: allowed });

  // Any change of search or filter starts again from the first page.
  const change = (part) => setCriteria((c) => ({ ...c, page: 1, ...part }));
  const applySearch = useDebounced((value) => change({ q: value.trim() }), 240);
  const toPage = (page) => { setCriteria((c) => ({ ...c, page })); window.scrollTo(0, 0); };

  if (!allowed) return h(PageError, { error: forbidden() });

  const filtered = !!(criteria.q || criteria.action || criteria.user);
  let body;
  if (error) body = h(EmptyState, { icon: 'alert', title: apiErrorText(error) });
  else if (!data) body = h(SkeletonRows, { n: 8 });
  else if (!data.items.length) body = h(EmptyState, { icon: 'history', title: t('nothingFound'), text: filtered ? t('emptySearch') : '' });
  else {
    body = h(Fragment, null,
      h(Table, { head: [t('when'), t('who'), t('action'), t('what'), t('details')].map((label, i) => h('th', { key: i }, label)) },
        data.items.map((entry, i) => h(AuditRow, { key: entry.id ?? i, entry, schema }))),
      h(Pager, { page: data.page, limit: data.limit, total: data.total, onPage: toPage }));
  }

  return h(Fragment, null,
    h(PageHead, { title: t('audit'), sub: t('auditIntro') }),
    h('div', { className: 'toolbar' }, h(SearchBox, { value: text, onChange: (value) => { setText(value); applySearch(value); } })),
    // The choices of the two filters come with the log itself.
    h('div', { className: 'filters' }, data ? [
      h(FilterChip, { key: 'action', label: t('action'), value: criteria.action || null, options: data.actions.map((a) => ({ value: a, label: actionVerb(a) })), onPick: (v) => change({ action: v || '' }) }),
      h(FilterChip, { key: 'who', label: t('who'), value: criteria.user || null, options: data.users.map((n) => ({ value: n, label: n })), onPick: (v) => change({ user: v || '' }) }),
      filtered ? h(Button, { key: 'clear', kind: 'ghost', small: true, onClick: () => { setText(''); applySearch.cancel(); change({ q: '', action: '', user: '' }); } }, t('clearFilters')) : null,
    ] : null),
    h('div', { className: 'card' }, body));
}
