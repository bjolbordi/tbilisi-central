import { createElement as h } from 'react';
import { Icon } from './Icon.js';
import { cx } from '../lib/cx.js';

// A tinted box with an icon and a message.  kind: '' (information) | 'warn' | 'bad' | 'ok'
export function NoticeBox({ kind = '', icon, role, style, children }) {
  return h('div', { className: cx('notice-box', kind && `is-${kind}`), role, style }, h(Icon, { name: icon, size: 16 }), children);
}
