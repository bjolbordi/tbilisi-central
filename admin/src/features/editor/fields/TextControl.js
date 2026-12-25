import { createElement as h, useRef } from 'react';
import { useAutoGrow } from '../../../hooks/useAutoGrow.js';
import { cx } from '../../../lib/cx.js';

// Letters as people count them: an emoji or a Georgian letter is one.
const count = (s) => [...String(s ?? '')].length;

// "12/160" beside a field with a length limit; red once it is over.
export function Counter({ value, max }) {
  const n = count(value);
  return h('span', { className: cx('count', n > max && 'is-over') }, `${n}/${max}`);
}

// One line or several lines of text. A field with several lines grows with what is written.
//   locale: the language of the text, for the browser's spelling check and screen readers
export function TextControl({ field, value, onChange, editable, locale = null }) {
  const multi = field.type === 'textarea';
  const ref = useRef(null);
  useAutoGrow(ref, value, multi ? 520 : 0);
  return h(multi ? 'textarea' : 'input', {
    ref,
    className: multi ? 'textarea' : 'input',
    value: value ?? '',
    disabled: !editable,
    lang: locale || undefined,
    type: multi ? undefined : 'text',
    rows: multi ? (field.max > 1000 ? 8 : 3) : undefined,
    spellCheck: multi ? true : undefined,
    inputMode: field.type === 'url' ? 'url' : field.type === 'email' ? 'email' : undefined,
    placeholder: field.type === 'url' ? 'https://' : undefined,
    onChange: (e) => onChange(e.target.value),
  });
}
