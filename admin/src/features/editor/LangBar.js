import { createElement as h } from 'react';
import { Segmented } from '../../components/Segmented.js';
import { Switch } from '../../components/Switch.js';
import { t } from '../../lib/i18n.js';

// The bar above the form that chooses the content language: one language at a time, or Georgian
// side by side with a translation. On the right, a badge for each translation that needs work.
//   view: { locale, compare }    onView(view)
export function LangBar({ locales, defaultLocale, view, translation, onView }) {
  const others = locales.filter((l) => l !== defaultLocale);
  const stateOf = (l) => translation?.[l]?.state || null;
  // Side by side, Georgian stays on the left and a press picks what stands beside it.
  const pick = (l) => onView(view.compare && l !== defaultLocale ? { locale: l, compare: l } : { locale: l, compare: null });
  const setCompare = (on) => {
    const target = others.includes(view.locale) ? view.locale : others[0];
    onView(on ? { locale: target, compare: target } : { locale: view.locale, compare: null });
  };
  return h('div', { className: 'langbar' },
    h('span', { className: 'langbar-label' }, t('contentLang')),
    h(Segmented, {
      label: t('contentLang'), onSelect: pick,
      options: locales.map((l) => ({ value: l, label: l.toUpperCase(), title: t(l) })),
      selected: view.compare ? [defaultLocale, view.compare] : view.locale,
    }),
    others.length ? h(Switch, { checked: !!view.compare, onChange: setCompare }, t('sideBySide')) : null,
    h('span', { className: 'grow' }),
    others.filter((l) => stateOf(l) && stateOf(l) !== 'none')
      .map((l) => h('span', { key: l, className: `lang lang-${stateOf(l)}`, title: t(`tr.${stateOf(l)}`, { lang: t(l) }) }, l)));
}
