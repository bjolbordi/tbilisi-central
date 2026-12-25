import { createElement as h } from 'react';
import { t } from '../lib/i18n.js';

// One small badge per translation language, coloured by how the translation stands.
//   trState: { en: 'ok' | 'missing' | 'outdated' | 'none' }    locales: the languages to show
export function LangBadges({ trState, locales }) {
  return h('span', { className: 'row', style: { gap: '4px' } }, locales.map((l) => {
    const st = trState?.[l] || 'none';
    return h('span', { key: l, className: `lang lang-${st}`, title: st === 'none' ? t('trNone') : t(`tr.${st}`, { lang: t(l) }) }, l);
  }));
}
