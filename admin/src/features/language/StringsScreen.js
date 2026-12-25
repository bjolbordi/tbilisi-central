import { createElement as h, Fragment, useCallback, useMemo, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { useConfirm } from '../../app/DialogProvider.js';
import { Button } from '../../components/Button.js';
import { NoticeBox } from '../../components/NoticeBox.js';
import { SearchBox } from '../../components/SearchBox.js';
import { Switch } from '../../components/Switch.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { PageError } from '../../components/PageError.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDebounced } from '../../hooks/useDebounced.js';
import { useHotkey } from '../../hooks/useHotkey.js';
import { useLatest } from '../../hooks/useLatest.js';
import { useUnsavedGuard } from '../../hooks/useUnsavedGuard.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { get, put, forbidden } from '../../lib/api.js';
import { t, apiErrorText, errorText } from '../../lib/i18n.js';
import { StringRow, lostPlaceholders } from './StringRow.js';

// The order of the groups on the page. A key's group is the part before its first dot.
const GROUPS = ['nav', 'ui', 'shops', 'shop', 'rail', 'contact', 'gallery', 'tour', 'page', 'hours', 'directory', 'media', 'notice'];
const groupOf = (key) => (GROUPS.includes(key.split('.')[0]) ? key.split('.')[0] : 'other');

// The text in force for every key and language: the staff's own wording, else the standard one.
const valuesOf = (defaults, overrides, locales) => Object.fromEntries(Object.keys(defaults)
  .map((key) => [key, Object.fromEntries(locales.map((l) => [l, overrides[key]?.[l] || defaults[key][l] || '']))]));

const isChanged = (defaults, vals, key, locales) => locales.some((l) => vals[key][l] !== (defaults[key][l] || ''));

// The keys that pass the search and the "changed only" switch.
function matching(defaults, vals, locales, { q, onlyChanged }) {
  const needle = q.toLowerCase();
  return Object.keys(defaults).filter((key) => (!onlyChanged || isChanged(defaults, vals, key, locales))
    && (!needle || key.toLowerCase().includes(needle) || locales.some((l) => vals[key][l].toLowerCase().includes(needle))));
}

// The short wording of the visitor site: buttons, phrases about opening hours, page titles.
export function StringsScreen() {
  const { schema } = useSession();
  const allowed = !!schema.permissions.strings;
  const { data, error } = useLoader(() => get('/strings'), [], { enabled: allowed });
  useDocumentTitle(t('strings'));
  if (!allowed) return h(PageError, { error: forbidden() });
  if (error) return h(PageError, { error });
  if (!data) return h('div', { className: 'card' }, h(SkeletonRows, { n: 8 }));
  return h(StringsEditor, { first: data });
}

function StringsEditor({ first }) {
  const { schema, config, user, setStringOverrides } = useSession();
  const toast = useToast();
  const confirm = useConfirm();
  const { locales, defaultLocale } = config;
  const perms = schema.permissions;
  // Translators change only the wording of their own languages.
  const editable = useMemo(
    () => locales.filter((l) => perms.stringsFull || (user.role === 'translator' && l !== defaultLocale && (user.locales || []).includes(l))),
    [locales, perms.stringsFull, user, defaultLocale],
  );

  const [defaults, setDefaults] = useState(first.defaults);
  const [vals, setVals] = useState(() => valuesOf(first.defaults, first.overrides, locales));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState('');
  const [filter, setFilter] = useState({ q: '', onlyChanged: false });
  // The rows on the page. They are chosen when the search or the switch changes (and after a
  // save), not as text is typed, so the row being edited never slips away under the cursor.
  const [shown, setShown] = useState(() => Object.keys(first.defaults));
  const latest = useLatest({ vals, defaults, filter });
  useUnsavedGuard(dirty);

  const applyFilter = (next) => { setFilter(next); setShown(matching(latest.current.defaults, latest.current.vals, locales, next)); };
  const applySearch = useDebounced((value) => applyFilter({ ...latest.current.filter, q: value.trim() }), 200);

  const onChange = useCallback((key, locale, value) => {
    setVals((old) => ({ ...old, [key]: { ...old[key], [locale]: value } }));
    setDirty(true);
  }, []);
  const onReset = useCallback((key) => {
    setVals((old) => ({ ...old, [key]: { ...old[key], ...Object.fromEntries(editable.map((l) => [l, latest.current.defaults[key][l] || ''])) } }));
    setDirty(true);
  }, [editable, latest]);

  const save = async () => {
    if (saving) return;
    const anyLost = Object.keys(defaults).some((key) => locales.some((l) => lostPlaceholders(defaults[key][l], vals[key][l]).length));
    if (anyLost && !(await confirm({ title: t('save'), text: t('strLostConfirm'), confirm: t('save') }))) return;
    setSaving(true);
    try {
      const res = await put('/strings', { strings: vals });
      const next = valuesOf(res.defaults, res.overrides, locales);
      setDefaults(res.defaults);
      setVals(next);
      setStringOverrides(res.overrides);
      setDirty(false);
      setShown(matching(res.defaults, next, locales, filter));
      toast(t('saved'));
    } catch (err) {
      const firstError = err.data?.errors?.[0] || err.data?.denied?.[0];
      toast(firstError ? `${firstError.path}: ${errorText(firstError)}` : apiErrorText(err), 'bad', 6000);
    } finally {
      setSaving(false);
    }
  };
  useHotkey('s', () => { if (dirty) save(); });

  return h(Fragment, null,
    h('div', { className: 'edit-bar' },
      h('div', { className: 'grow', style: { minWidth: '220px' } }, h('h1', { className: 'edit-title' }, t('strings'))),
      editable.length ? h(Button, { kind: 'primary', icon: 'save', disabled: !dirty, busy: saving, onClick: save }, t('save')) : null),
    h('p', { className: 'page-sub', style: { margin: '0 0 14px' } }, t('strIntro')),
    h('div', { className: 'toolbar' },
      h(SearchBox, { value: text, onChange: (value) => { setText(value); applySearch(value); } }),
      h(Switch, { checked: filter.onlyChanged, onChange: (on) => applyFilter({ ...filter, onlyChanged: on }) }, t('strOnlyChanged'))),
    editable.length ? null : h(NoticeBox, { icon: 'lock', style: { marginBottom: '14px' } }, h('span', null, t('readOnlyRole'))),
    h('div', null,
      shown.length ? null : h('div', { className: 'card' }, h(EmptyState, { icon: 'search', title: t('nothingFound'), text: t('strNothing') })),
      [...GROUPS, 'other'].map((group) => {
        const keys = shown.filter((key) => groupOf(key) === group);
        if (!keys.length) return null;
        return h('section', { key: group, className: 'card str-group' },
          h('div', { className: 'card-head' }, h('h3', { className: 'grow' }, t(`strGroup.${group}`)), h('span', { className: 'muted' }, keys.length)),
          keys.map((key) => h(StringRow, { key, name: key, values: vals[key], standard: defaults[key], locales, editable, onChange, onReset })));
      })));
}
