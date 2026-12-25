import { createElement as h } from 'react';

// One icon from the sprite at the top of the page (web/index.html).
export function Icon({ id }) {
  return h('svg', { className: 'icon', 'aria-hidden': 'true' }, h('use', { href: `#i-${id}` }));
}
