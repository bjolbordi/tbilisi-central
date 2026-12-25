import { createElement as h, Fragment } from 'react';

const mark = h('svg', { viewBox: '0 0 52 44', 'aria-hidden': 'true' },
  h('path', { fill: 'currentColor', d: 'M10 3h32l3 6H7zM5 13h42l3 6H2zM0 23h52l-4 7H30v11h-8V30H4z' }));

// The mark of the centre with its name beside it. The element around it (class "brand") is the caller's.
export const Brand = () => h(Fragment, null, mark, h('span', null, 'TBILISI', h('br'), 'CENTRAL'));
