import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { NoticeBox } from '../../components/NoticeBox.js';
import { TranslationBar, translatedShare } from '../../components/TranslationBar.js';
import { t } from '../../lib/i18n.js';

function LegendItem({ color, children }) {
  return h('span', null, h('i', { style: { background: color } }), children);
}

// How far the translation of the whole site is, one bar per language. Each opens the page that
// lists what is left.
export function TranslationCard({ translation }) {
  return h('section', { className: 'card span-6' },
    h('div', { className: 'card-head' }, h(Icon, { name: 'translate', size: 17 }), h('h3', null, t('translationProgress'))),
    h('div', { className: 'card-body stack' }, Object.entries(translation).map(([loc, n]) => h('a', { key: loc, href: '#/translations', style: { textDecoration: 'none' } },
      h('div', { className: 'row', style: { marginBottom: '8px' } },
        h('span', { className: 'lang' }, loc), h('b', null, t(loc)), h('span', { className: 'grow' }),
        h('span', { className: 'muted' }, translatedShare(n) || t('trNone'))),
      h(TranslationBar, n),
      h('div', { className: 'legend' },
        h(LegendItem, { color: 'var(--ok)' }, `${t('trOk')}: ${n.ok}`),
        h(LegendItem, { color: '#E0A100' }, `${t('trOutdated')}: ${n.outdated}`),
        h(LegendItem, { color: 'var(--bad)' }, `${t('trMissing')}: ${n.missing}`))))),
    h('div', { className: 'card-foot' }, h(NoticeBox, { icon: 'info' }, h('span', null, t('publicRule')))));
}
