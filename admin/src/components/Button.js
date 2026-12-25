import { createElement as h } from 'react';
import { Icon } from './Icon.js';
import { cx } from '../lib/cx.js';

// The admin's button. With `href` it is a link drawn as a button. Without a label it is a square
// icon button, and its `title` is also its name for screen readers.
//   kind: 'primary' | 'dark' | 'ghost' | 'danger'    busy: shows a spinner and takes no clicks
export function Button({ kind = '', icon = null, small = false, busy = false, href, type = 'button', title, className, children, ...rest }) {
  const hasLabel = children != null && children !== false && children !== '';
  const props = {
    className: cx('btn', kind && `btn-${kind}`, small && 'btn-sm', !hasLabel && 'btn-icon', busy && 'is-busy', className),
    title,
    'aria-label': hasLabel ? undefined : title,
    ...rest,
  };
  const picture = icon ? h(Icon, { name: icon, size: small ? 15 : 17 }) : null;
  return href != null
    ? h('a', { ...props, href }, picture, hasLabel ? children : null)
    : h('button', { ...props, type }, picture, hasLabel ? children : null);
}
