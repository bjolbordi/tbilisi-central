import { createElement as h } from 'react';

// A card in the editor's side column, with an optional heading.
export function Panel({ title = null, children }) {
  return h('section', { className: 'card panel' }, h('div', { className: 'card-body' }, title ? h('h4', null, title) : null, children));
}
