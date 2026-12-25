import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';

// A picture in its frame, or a placeholder icon when there is no picture.
export function Thumb({ url, alt = '' }) {
  return h('div', { className: 'ph' }, url ? h('img', { src: url, alt, loading: 'lazy' }) : h(Icon, { name: 'image', size: 22 }));
}
