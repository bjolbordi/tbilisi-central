import { createElement as h, Fragment, useEffect, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useRouter } from '../../app/RouterProvider.js';
import { PageHead } from '../../components/PageHead.js';
import { Button } from '../../components/Button.js';
import { Icon } from '../../components/Icon.js';
import { FilterChip } from '../../components/FilterChip.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { Table, OpenRow } from '../../components/Table.js';
import { Pager } from '../../components/Pager.js';
import { LangBadges } from '../../components/LangBadges.js';
import { TranslationBar, translatedShare } from '../../components/TranslationBar.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { get, qs } from '../../lib/api.js';
import { t, L, apiErrorText } from '../../lib/i18n.js';
import { fmtDate, relTime } from '../../lib/format.js';
import { hashFor } from '../../lib/router.js';
import { hasLocalized } from '../../lib/schema.js';
import { cx } from '../../lib/cx.js';

const LIMIT = 50;
const NO_FILTERS = { collection: '', state: '', locale: '' };

// One language's progress as a card. Its three counts are buttons that filter the list below to
// that state in that language; pressing the one that is on takes the filter off.
function LanguageCard({ locale, counts, wide, chosen, onPick }) {
  const part = (key, label, color) => h('button', { type: 'button', className: cx('chip', chosen === key && 'is-on'), onClick: () => onPick(chosen === key ? null : key) },
    h('i', { className: 'dot', style: { display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: color } }), `${label}: ${counts[key]}`);
  return h('section', { className: cx('card', !wide && 'span-6') }, h('div', { className: 'card-body stack', style: { gap: '12px' } },
    h('div', { className: 'row' }, h('span', { className: 'lang' }, locale), h('b', null, t(locale)), h('span', { className: 'grow' }), h('b', null, translatedShare(counts) || t('trNone'))),
    h(TranslationBar, counts),
    h('div', { className: 'row-wrap' }, part('missing', t('trMissing'), 'var(--bad)'), part('outdated', t('trOutdated'), '#E0A100'), part('ok', t('trOk'), 'var(--ok)'))));
}

// A record or a single page with its translation badges. The whole row opens it in the language
// that needs work most.
function TranslationRow({ href, icon, title, section, trState, updatedAt, locales, onOpen }) {
  return h(OpenRow, { except: 'a', onOpen },
    h('td', null, h('div', { className: 'cell-title' }, h('span', { className: 'muted' }, h(Icon, { name: icon || 'file', size: 17 })), h('b', null, title || t('untitled')))),
    h('td', { className: 'muted' }, section),
    h('td', null, h(LangBadges, { trState, locales })),
    h('td', null, updatedAt ? h('span', { className: 'muted nowrap', title: fmtDate(updatedAt, true) }, relTime(updatedAt)) : null),
    h('td', { style: { textAlign: 'right' } }, h('a', { className: 'btn btn-sm', href }, h(Icon, { name: 'translate', size: 15 }), t('trOpen'))));
}

// What still needs translating: progress per language, and every record and single page with
// the state of its translations. The filters live in the address, so a view can be linked.
export function TranslationsScreen({ query }) {
  const { schema, config } = useSession();
  const { navigate, replaceSilently } = useRouter();
  const [criteria, setCriteria] = useState(() => ({ collection: query.collection || '', state: query.state || '', locale: query.locale || '', page: Number(query.page) || 1 }));
  useDocumentTitle(t('translations'));

  useEffect(() => {
    replaceSilently(hashFor('translations', { collection: criteria.collection, state: criteria.state, locale: criteria.locale, page: criteria.page > 1 ? criteria.page : '' }));
  }, [replaceSilently, criteria]);

  const { data, error } = useLoader(() => get(`/translations${qs({ ...criteria, limit: LIMIT })}`), [criteria]);
  // Any change of filter starts again from the first page.
  const change = (part) => setCriteria((c) => ({ ...c, page: 1, ...part }));

  const collection = schema.collections[criteria.collection];
  const filtered = !!(criteria.collection || criteria.state);
  const translatable = Object.values(schema.collections).filter((d) => hasLocalized(d.fields));
  const others = config.locales.filter((l) => l !== config.defaultLocale);

  let body;
  if (error) body = h(EmptyState, { icon: 'alert', title: apiErrorText(error) });
  else if (!data) body = h(SkeletonRows, { n: 8 });
  else {
    // The single pages are few and come with every answer; they lead the first page of the list.
    const globals = criteria.page === 1 && !criteria.collection
      ? data.globals.filter((g) => !criteria.state || (criteria.locale ? g.trState[criteria.locale] === criteria.state : Object.values(g.trState).includes(criteria.state)))
      : [];
    // The language to open a record in: the first with something missing, else outdated, else the first.
    const target = (trState) => data.locales.find((l) => trState[l] === 'missing') || data.locales.find((l) => trState[l] === 'outdated') || data.locales[0];
    if (!data.items.length && !globals.length) {
      body = filtered
        ? h(EmptyState, { icon: 'search', title: t('nothingFound'), text: t('emptySearch') }, h(Button, { onClick: () => change(NO_FILTERS) }, t('clearFilters')))
        : h(EmptyState, { icon: 'check', title: t('trAllDone') });
    } else {
      const row = (key, href, icon, title, section, item) => h(TranslationRow, { key, href, icon, title, section, trState: item.trState, updatedAt: item.updatedAt, locales: others, onOpen: () => navigate(href) });
      body = h(Fragment, null,
        h(Table, { head: [t('col.title'), t('collection'), t('col.translation'), t('col.updatedAt'), ''].map((label, i) => h('th', { key: i }, label)) },
          globals.map((g) => row(`g:${g.global}`, hashFor(`g/${g.global}`, { lang: target(g.trState) }), schema.globals[g.global]?.icon, L(schema.globals[g.global]?.label) || g.title, '·', g)),
          data.items.map((it) => row(`${it.collection}:${it.id}`, hashFor(`c/${it.collection}/${it.id}`, { lang: target(it.trState) }), schema.collections[it.collection]?.icon, it.title, L(schema.collections[it.collection]?.label), it))),
        data.total > LIMIT ? h(Pager, { page: criteria.page, limit: LIMIT, total: data.total, onPage: (page) => setCriteria((c) => ({ ...c, page })) }) : null);
    }
  }

  return h(Fragment, null,
    h(PageHead, { title: t('translations'), sub: t('trIntro') }),
    h('div', { className: 'dash', style: { marginBottom: '16px' } },
      data ? data.locales.map((loc) => h(LanguageCard, {
        key: loc, locale: loc, counts: data.summary[loc], wide: data.locales.length <= 1,
        chosen: criteria.locale === loc ? criteria.state : null,
        onPick: (state) => change(state ? { state, locale: loc } : { state: '', locale: '' }),
      })) : null),
    h('div', { className: 'filters' },
      h(FilterChip, {
        label: t('collection'), value: collection ? criteria.collection : null,
        options: translatable.map((d) => ({ value: d.slug, label: L(d.label), ic: d.icon })),
        onPick: (slug) => change({ collection: slug || '' }),
      }),
      criteria.state ? h('button', { className: 'chip is-on', type: 'button', onClick: () => change({ state: '', locale: '' }) },
        `${t('state')}: ${t(`tr.${criteria.state}`, { lang: criteria.locale ? t(criteria.locale) : t('all') })}`,
        h('span', { className: 'chip-x' }, h(Icon, { name: 'x', size: 13 }))) : null,
      filtered ? h(Button, { kind: 'ghost', small: true, onClick: () => change(NO_FILTERS) }, t('clearFilters')) : null),
    h('div', { className: 'card' }, body));
}
