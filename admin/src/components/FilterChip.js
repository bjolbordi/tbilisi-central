import { createElement as h } from 'react';
import { Dropdown } from './Menu.js';
import { Icon } from './Icon.js';
import { t } from '../lib/i18n.js';
import { cx } from '../lib/cx.js';

// A filter as a rounded chip. Pressing it opens the choices; once one is chosen the chip turns
// dark, names the choice, and gets a small X that clears it.
//   options: [{ value, label, ic }]    value: the chosen value, or null    onPick(value | null)
export function FilterChip({ label, value, options, onPick }) {
  const chosen = value != null && value !== '';
  const items = [
    { label: t('all'), on: !chosen, onClick: () => onPick(null) },
    { sep: true },
    ...options.map((o) => ({ label: o.label, ic: o.ic, on: o.value === value, onClick: () => onPick(o.value) })),
  ];
  return h(Dropdown, { items }, (open) => h('button', {
    className: cx('chip', chosen && 'is-on'), type: 'button', 'aria-haspopup': 'menu',
    onClick: (e) => { if (!e.target.closest('.chip-x')) open(e); },
  },
  chosen ? `${label}: ${options.find((o) => o.value === value)?.label || value}` : label,
  chosen
    ? h('span', { className: 'chip-x', role: 'button', 'aria-label': t('clear'), onClick: () => onPick(null) }, h(Icon, { name: 'x', size: 13 }))
    : h(Icon, { name: 'chevDown', size: 14 })));
}
