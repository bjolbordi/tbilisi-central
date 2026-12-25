import { createElement as h } from 'react';
import { useSite } from '../../lib/site.js';

const glyph = {
  tower: 'M9 3h10l1.500 4h-13zM6.500 9h15l1.500 4h-18zM3 15h22l-2 4h-7v4h-4v-4H5z',
  canopy: 'M3 3h5v18q-5-4-5-10zM10 3h8v19h-8zM20 3h5v8q0 6-5 10z',
  line: 'M6 2h3v8l8 7v7h-3v-5.600L6 11.400zM4 3h7v4H4zM12 20h7v4h-7z',
  panel: 'M3 4h22v18H3zm2 2v14h9V6z',
};

// Lets whoever looks at the preview try the forms of the menu. The server sends the list of forms in
// preview mode only, so visitors of the site never see this.
export function MenuFormPicker({ form, onPick }) {
  const { t, menuForms } = useSite();
  if (!menuForms) return null;
  return h('div', { className: 'formPicker', role: 'group', 'aria-label': t['nav.menu'] },
    menuForms.map(({ value, label }) => h('button', { key: value, 'data-form': value, 'aria-pressed': value === form, 'aria-label': label, title: label, onClick: () => onPick(value) },
      h('svg', { viewBox: '0 0 28 26', 'aria-hidden': 'true' }, h('path', { d: glyph[value], fillRule: 'evenodd' })), h('span', null, label))));
}
