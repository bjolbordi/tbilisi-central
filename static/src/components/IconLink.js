import { createElement as h } from 'react';
import { Icon } from './Icon.js';
import { safeUrl } from '../lib/text.js';

export function IconLink({ href, icon, className, children, ...rest }) {
  const url = safeUrl(href);
  if (!url) return null;
  const outside = url.startsWith('http') ? { target: '_blank', rel: 'noopener' } : null;
  return h('a', { href: url, className, ...outside, ...rest }, h(Icon, { id: icon }), children);
}
