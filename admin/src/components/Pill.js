import { createElement as h } from 'react';
import { cx } from '../lib/cx.js';

// A small rounded label.  kind: '' | 'ok' | 'warn' | 'bad' | 'info' | 'accent'
// `plain` leaves out the dot in front.
export function Pill({ kind = '', plain = false, className, children }) {
  return h('span', { className: cx('pill', plain && 'pill-plain', kind && `pill-${kind}`, className) }, children);
}
