import { createElement as h, memo, useRef } from 'react';
import { Button } from '../../components/Button.js';
import { FieldError } from '../../components/Field.js';
import { useAutoGrow } from '../../hooks/useAutoGrow.js';
import { t } from '../../lib/i18n.js';
import { cx } from '../../lib/cx.js';

// The pieces a wording fills in when shown: "{name}", "{n}".
const placeholders = (text) => [...String(text || '').matchAll(/\{(\w+)\}/g)].map((m) => m[0]);

// The placeholders of the standard wording that the changed wording no longer has.
export const lostPlaceholders = (standard, text) => placeholders(standard).filter((ph) => text && !text.includes(ph));

function WordingInput({ name, locale, value, standard, disabled, onChange }) {
  const ref = useRef(null);
  useAutoGrow(ref, value, 200);
  return h('div', null,
    h('div', { className: 'row', style: { marginBottom: '4px' } }, h('span', { className: 'lang' }, locale)),
    h('textarea', { ref, className: 'textarea', rows: 1, lang: locale, value, disabled, placeholder: standard || '', 'aria-label': `${name} ${locale}`, style: { minHeight: '38px' }, onChange: (e) => onChange(e.target.value) }));
}

// One wording of the visitor site in every language, with the way back to the standard text.
//   name: the wording's key ("hours.openNow")    values, standard: { ka, en }
//   editable: the languages this person may change    onChange(name, locale, text)    onReset(name)
// Drawn again only when its own text changes, so typing stays quick among hundreds of rows.
export const StringRow = memo(function StringRow({ name, values, standard, locales, editable, onChange, onReset }) {
  const changed = locales.some((l) => values[l] !== (standard[l] || ''));
  const lost = locales.flatMap((l) => lostPlaceholders(standard[l], values[l]).map((ph) => `${l.toUpperCase()}: ${t('strPlaceholderLost', { ph })}`));
  return h('div', { className: cx('str-row', changed && 'is-changed'), 'data-key': name },
    h('div', { className: 'str-key' }, name, h(FieldError, { message: lost.join(' · ') })),
    locales.map((l) => h(WordingInput, { key: l, name, locale: l, value: values[l], standard: standard[l], disabled: !editable.includes(l), onChange: (text) => onChange(name, l, text) })),
    h('div', null, h(Button, { kind: 'ghost', icon: 'undo', small: true, title: t('strReset'), hidden: !changed || !editable.length, onClick: () => onReset(name) })));
});
