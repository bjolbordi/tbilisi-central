import { createElement as h } from 'react';

// A row of joined buttons where one (or, for the side-by-side language view, two) is on.
//   options: [{ value, label, title }]    selected: a value or a list of values
export function Segmented({ label, options, selected, onSelect }) {
  const on = Array.isArray(selected) ? selected : [selected];
  return h('div', { className: 'seg', role: 'group', 'aria-label': label },
    options.map((o) => h('button', { key: o.value, type: 'button', className: on.includes(o.value) ? 'is-on' : '', title: o.title, onClick: () => onSelect(o.value) }, o.label)));
}
