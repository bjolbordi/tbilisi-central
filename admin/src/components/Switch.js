import { createElement as h } from 'react';

// An on/off switch with its label beside it.
export function Switch({ checked, onChange, disabled = false, children }) {
  return h('label', { className: 'switch' },
    h('input', { type: 'checkbox', checked: !!checked, disabled, onChange: (e) => onChange(e.target.checked) }),
    h('span', { className: 'switch-track' }),
    h('span', { className: 'switch-label' }, children));
}
