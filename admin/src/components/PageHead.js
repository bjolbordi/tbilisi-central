import { createElement as h } from 'react';

// The top of a page: its title, a line under it, and the page's main buttons as children.
// Pass `sub: ''` to keep the line's place while its text is still loading.
export function PageHead({ title, sub, children = null }) {
  return h('div', { className: 'page-head' },
    h('div', { className: 'grow' }, h('h1', { className: 'page-title' }, title), sub != null ? h('p', { className: 'page-sub' }, sub) : null),
    children);
}
