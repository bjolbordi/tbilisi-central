import { createElement as h } from 'react';
import { Icon } from './Icon.js';

// What a list, a card or a whole page shows when there is nothing to show: an icon, a line, an
// optional second line, and an optional button as the child.
export function EmptyState({ icon, title, text = '', children = null }) {
  return h('div', { className: 'empty' },
    h('div', { className: 'empty-icon' }, h(Icon, { name: icon, size: 24 })),
    h('h4', null, title),
    text ? h('p', null, text) : null,
    children);
}
