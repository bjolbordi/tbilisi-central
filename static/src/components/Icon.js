import { createElement as h } from 'react';

export function Icon({ id }) {
  return h('svg', { className: 'icon', 'aria-hidden': 'true' }, h('use', { href: `#i-${id}` }));
}
