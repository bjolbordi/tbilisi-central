import { createElement as h, Fragment, useEffect, useMemo, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useRouter } from '../../app/RouterProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { PageHead } from '../../components/PageHead.js';
import { PageError } from '../../components/PageError.js';
import { Button } from '../../components/Button.js';
import { Icon } from '../../components/Icon.js';
import { NoticeBox } from '../../components/NoticeBox.js';
import { SearchBox } from '../../components/SearchBox.js';
import { FilterChip } from '../../components/FilterChip.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { Pager } from '../../components/Pager.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { get, post, qs, notFound } from '../../lib/api.js';
import { t, L, getLang, apiErrorText, errorText } from '../../lib/i18n.js';
import { hashFor } from '../../lib/router.js';
import { DropZone } from '../media/DropZone.js';
import { useUploader } from '../media/useUploader.js';
import { useFilters } from './filterOptions.js';
import { SavedViews } from './SavedViews.js';
import { RecordTable } from './RecordTable.js';
import { MediaGrid } from './MediaGrid.js';
import { BulkBar } from './BulkBar.js';

// What the address says the list should show: the search, the sorting, the page, the filters.
const criteriaFrom = (query) => ({
  q: query.q || '',
  sort: query.sort || '',
  page: Number(query.page) || 1,
  filters: Object.fromEntries(Object.entries(query).filter(([k]) => k.startsWith('f.')).map(([k, v]) => [k.slice(2), v])),
});

const filterParams = (filters) => Object.fromEntries(Object.entries(filters).map(([k, v]) => [`f.${k}`, v]));

// One list page for every collection: search, filter chips, sorting, saved views, bulk actions
// and the bin. Photos are shown as a grid with an upload area on top.
export function ListScreen({ collection, query }) {
  const { schema } = useSession();
  const def = schema.collections[collection];
  if (!def) return h(PageError, { error: notFound() });
  return h(List, { collection, def, query });
}

function List({ collection, def, query }) {
  const { schema, config } = useSession();
  const { navigate, replaceSilently } = useRouter();
  const toast = useToast();
  const upload = useUploader();
  const perms = schema.permissions.collections[collection];
  const isMedia = collection === 'media';
  const trashed = query.trashed === '1';

  const [criteria, setCriteria] = useState(() => criteriaFrom(query));
  const [text, setText] = useState(criteria.q);            // the search box as typed, before it is applied
  const [selected, setSelected] = useState(() => new Set());
  const filters = useFilters(def, config);
  const filtered = Object.keys(criteria.filters).length > 0;

  useDocumentTitle(L(def.label));

  // The address as it stands for these criteria.
  const addressQuery = useMemo(() => ({
    q: criteria.q, sort: criteria.sort, page: criteria.page > 1 ? criteria.page : '', trashed: trashed ? '1' : '', ...filterParams(criteria.filters),
  }), [criteria, trashed]);

  // Keep the address in step with what is shown, so a reload or a copied link gives the same list.
  useEffect(() => { replaceSilently(hashFor(`c/${collection}`, addressQuery)); }, [replaceSilently, collection, addressQuery]);

  const { data, error, reload } = useLoader(() => get(`/c/${collection}${qs({
    q: criteria.q, sort: criteria.sort, page: criteria.page, limit: isMedia ? 48 : 25, trashed: trashed ? '1' : '', locale: getLang(), ...filterParams(criteria.filters),
  })}`), [collection, criteria, trashed, isMedia]);

  const change = (part) => setCriteria((c) => ({ ...c, page: 1, ...part }));
  const applySearch = useDebounced((value) => change({ q: value.trim() }), 240);
  const setFilter = (key, value) => {
    const next = { ...criteria.filters };
    if (value == null) delete next[key]; else next[key] = value;
    change({ filters: next });
  };
  const clearAll = () => { setText(''); change({ q: '', filters: {} }); };
  const toPage = (page) => { setCriteria((c) => ({ ...c, page })); window.scrollTo(0, 0); };

  const select = (ids, on) => setSelected((old) => {
    const next = new Set(old);
    for (const id of ids) { if (on) next.add(id); else next.delete(id); }
    return next;
  });

  const runBulk = async (action) => {
    try {
      const res = await post(`/c/${collection}/bulk`, { ids: [...selected], action });
      if (res.failed.length) {
        const first = res.failed[0];
        const why = first.errors?.[0] ? errorText(first.errors[0]) : apiErrorText({ code: first.code });
        toast(`${res.ok.length} ✓ · ${res.failed.length} ✕ (${why})`, res.ok.length ? 'ok' : 'bad', 6000);
      } else toast(`${res.ok.length} ✓`);
      setSelected(new Set());
      reload();
    } catch (err) {
      toast(apiErrorText(err), 'bad');
    }
  };

  const newLink = (label) => h('a', { className: 'btn btn-primary', href: `#/c/${collection}/new` }, h(Icon, { name: 'plus', size: 17 }), label);

  let body;
  if (error) body = h(EmptyState, { icon: 'alert', title: apiErrorText(error) });
  else if (!data) body = h(SkeletonRows, { n: 8 });
  else if (!data.items.length) {
    body = trashed ? h(EmptyState, { icon: 'trash', title: t('emptyBin') })
      : criteria.q || filtered ? h(EmptyState, { icon: 'search', title: t('nothingFound'), text: t('emptySearch') }, h(Button, { onClick: clearAll }, t('clearFilters')))
        : h(EmptyState, { icon: def.icon, title: t('emptyList'), text: perms.create && !isMedia ? t('emptyListText') : '' }, perms.create && !isMedia ? newLink(t('newRecord')) : null);
  } else {
    body = h(Fragment, null,
      isMedia && !trashed
        ? h(MediaGrid, { items: data.items })
        : h(RecordTable, {
          def, data, config, trashed, canSelect: perms.trash || perms.publish, selected, onSelect: select,
          sort: criteria.sort || def.list?.sort || '-updatedAt', onSort: (sort) => change({ sort }),
          onOpen: (it) => navigate(`#/c/${collection}/${it.id}`),
        }),
      h(Pager, { page: data.page, limit: data.limit, total: data.total, onPage: toPage }));
  }

  return h(Fragment, null,
    h(PageHead, { title: trashed ? `${L(def.label)}: ${t('bin')}` : L(def.label), sub: data ? t('total', { n: data.total }) : '' },
      perms.create && !trashed && !isMedia ? newLink(t('newItem', { name: L(def.singular).toLowerCase() })) : null),
    isMedia && perms.create && !trashed
      ? h('div', { style: { marginBottom: '14px' } }, h(DropZone, { onFiles: async (files) => { if ((await upload(files)).length) reload(); } }))
      : null,
    def.siteNote ? h(NoticeBox, { icon: 'info', style: { marginBottom: '14px' } }, h('span', null, L(def.siteNote))) : null,
    h('div', { className: 'toolbar' },
      h(SearchBox, {
        value: text, placeholder: t('searchIn', { name: L(def.label) }), clearable: !!criteria.q,
        onChange: (value) => { setText(value); applySearch(value); },
        onClear: () => { setText(''); applySearch.cancel(); change({ q: '' }); },
      }),
      h('div', { className: 'grow' }),
      h(SavedViews, { collection, query: addressQuery }),
      perms.trash
        ? h('a', { className: `btn ${trashed ? 'btn-dark' : ''}`, href: hashFor(`c/${collection}`, trashed ? {} : { trashed: '1' }) },
          h(Icon, { name: trashed ? 'chevLeft' : 'trash', size: 17 }), trashed ? t('backToList') : t('bin'))
        : null),
    h('div', { className: 'filters' },
      !trashed && filters ? filters.map((f) => h(FilterChip, { key: f.key, label: f.label, options: f.options, value: criteria.filters[f.key] ?? null, onPick: (value) => setFilter(f.key, value) })) : null,
      !trashed && filters && filtered ? h(Button, { kind: 'ghost', small: true, onClick: () => change({ filters: {} }) }, t('clearFilters')) : null),
    h('div', { className: 'card' }, body),
    h('div', null, selected.size ? h(BulkBar, { count: selected.size, trashed, perms, onRun: runBulk, onClear: () => setSelected(new Set()) }) : null));
}
