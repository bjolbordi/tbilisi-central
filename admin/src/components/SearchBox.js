import { createElement as h, useRef } from 'react';
import { Icon } from './Icon.js';
import { t } from '../lib/i18n.js';

// A rounded search field with a magnifier. With `onClear` it also gets a small X, shown while
// `clearable` is true; clearing puts the cursor back in the field.
export function SearchBox({ value, onChange, placeholder = t('search'), onClear = null, clearable = false, style }) {
  const inputRef = useRef(null);
  return h('div', { className: 'search', style },
    h(Icon, { name: 'search', size: 16 }),
    h('input', { ref: inputRef, className: 'input', type: 'search', value, placeholder, 'aria-label': t('search'), onChange: (e) => onChange(e.target.value) }),
    onClear ? h('button', { className: 'search-clear', type: 'button', 'aria-label': t('clear'), hidden: !clearable, onClick: () => { onClear(); inputRef.current?.focus(); } }, h(Icon, { name: 'x', size: 14 })) : null);
}
