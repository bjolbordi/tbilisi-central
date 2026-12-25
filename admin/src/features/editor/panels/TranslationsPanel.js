import { createElement as h } from 'react';
import { useConfirm } from '../../../app/DialogProvider.js';
import { Button } from '../../../components/Button.js';
import { ActionButton } from '../../../components/ActionButton.js';
import { Icon } from '../../../components/Icon.js';
import { t } from '../../../lib/i18n.js';
import { Panel } from './Panel.js';

const NOTHING = { state: 'none', total: 0, ok: 0, missing: 0, outdated: 0, fields: [] };

// One translation language: how far it is, the first fields still to do (each leads to its field
// in the side-by-side view), and the way to say "the translation still fits" after the Georgian
// text changed.
function LanguageBlock({ locale, state, mayTranslate, labelFor, onCompare, onFocusField, onConfirm }) {
  const confirm = useConfirm();
  const todo = state.fields.filter((f) => f.status !== 'ok');
  return h('div', { className: 'stack', style: { gap: '8px' } },
    h('div', { className: 'row' },
      h('span', { className: `lang lang-${state.state}` }, locale),
      h('b', { className: 'grow' }, t(locale)),
      h('span', { className: 'muted', style: { fontSize: '12.5px' } }, state.state === 'none' ? t('trNone') : `${state.ok} / ${state.total}`)),
    todo.length ? h('ul', { className: 'checklist' },
      todo.slice(0, 6).map((f) => h('li', { key: f.path },
        h('span', { className: f.status === 'missing' ? 'ic-bad' : 'ic-warn' }, h(Icon, { name: f.status === 'missing' ? 'x' : 'alert', size: 14 })),
        h('button', { type: 'button', onClick: () => onFocusField(f.path) }, `${labelFor(f.path)}: ${t(f.status === 'missing' ? 'trMissing' : 'trOutdated').toLowerCase()}`))),
      todo.length > 6 ? h('li', { className: 'muted' }, t('andMore', { n: todo.length - 6 })) : null) : null,
    h('div', { className: 'row-wrap' },
      h(Button, { small: true, icon: 'columns', onClick: onCompare }, t('sideBySide')),
      state.outdated && mayTranslate ? h(ActionButton, {
        small: true, icon: 'check',
        before: () => confirm({ title: t('confirmTranslation'), text: t('confirmTranslationText') }),
        action: onConfirm,
      }, t('confirmTranslation')) : null));
}

// The state of every translation of the record.
//   translation: { en: { state, total, ok, missing, outdated, fields: [{ path, status }] } }
//   mayTranslate(locale)    onCompare(locale)    onFocusField(locale, path)    onConfirm(locale)
export function TranslationsPanel({ locales, translation, mayTranslate, labelFor, onCompare, onFocusField, onConfirm }) {
  return h(Panel, { title: t('translations') },
    h('div', { className: 'stack' }, locales.map((locale) => h(LanguageBlock, {
      key: locale, locale, state: translation?.[locale] || NOTHING, mayTranslate: mayTranslate(locale), labelFor,
      onCompare: () => onCompare(locale),
      onFocusField: (path) => onFocusField(locale, path),
      onConfirm: () => onConfirm(locale),
    }))));
}
