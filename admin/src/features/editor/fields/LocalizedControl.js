import { createElement as h } from 'react';
import { Button } from '../../../components/Button.js';
import { t } from '../../../lib/i18n.js';
import { isBlank } from '/shared/fields.js';
import { mayEdit } from '../permissions.js';
import { TextControl, Counter } from './TextControl.js';

// Plain Latin text (a brand name, a phone number) reads the same in every language, so it can be
// carried over from Georgian with one press.
const SAME_IN_ANY_LANGUAGE = /^[\x20-\x7E]+$/;

// One language of a text kept per language: its badge, how its translation stands, and the field.
function LanguageColumn({ field, value, path, roles, env, locale, onChange }) {
  const dl = env.defaultLocale;
  const editable = mayEdit(env, field, locale, roles);
  const text = value?.[locale];
  const state = locale !== dl ? env.translation?.[locale]?.fields?.find((f) => f.path === path)?.status || null : null;
  const canCopy = editable && locale !== dl && isBlank(text) && !isBlank(value?.[dl]) && field.type !== 'textarea' && SAME_IN_ANY_LANGUAGE.test(value[dl]);
  return h('div', { className: 'pair-col' },
    h('div', { className: 'row', style: { marginBottom: '6px' } },
      h('span', { className: `lang ${state ? `lang-${state}` : ''}` }, locale),
      state === 'outdated' ? h('span', { className: 'muted', style: { fontSize: '12px' } }, t('outdatedField')) : null,
      state === 'missing' ? h('span', { className: 'muted', style: { fontSize: '12px' } }, t('missingField')) : null,
      field.max ? h(Counter, { value: text, max: field.max }) : null,
      canCopy ? h(Button, { small: true, kind: 'ghost', onClick: () => onChange(locale, value[dl]) }, t('copyFromKa')) : null),
    h(TextControl, { field, value: text, editable, locale, onChange: (v) => onChange(locale, v) }));
}

// A text kept per language. Normally the language chosen in the bar above the form is shown; in
// the side-by-side view Georgian stands on the left and the translation on the right.
//   value: { ka, en, ... }    onChange(locale, text)
export function LocalizedControl({ field, value, path, roles, env, onChange }) {
  const dl = env.defaultLocale;
  const compare = env.view.compare && env.view.compare !== dl ? env.view.compare : null;
  const column = (locale) => h(LanguageColumn, { key: locale, field, value, path, roles, env, locale, onChange });
  return compare ? h('div', { className: 'pair' }, column(dl), column(compare)) : column(env.view.locale);
}
