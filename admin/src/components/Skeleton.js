import { createElement as h } from 'react';

// Grey bars that stand in for content while it loads.
export function SkeletonRows({ n = 6 }) {
  return h('div', { className: 'card-body stack' },
    Array.from({ length: n }, (_, i) => h('div', { key: i, className: 'skeleton', style: { width: `${90 - (i % 3) * 18}%` } })));
}
