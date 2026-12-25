import { createElement as h } from 'react';
import { cx } from '../lib/cx.js';

// The tab strip of a form.  tabs: [{ key, label, count }], where a count above zero is drawn as
// a red badge (problems waiting on that tab).
export function Tabs({ tabs, active, onSelect }) {
  return h('div', { className: 'tabs', role: 'tablist' },
    tabs.map((tab) => h('button', { key: tab.key, className: cx('tab', tab.key === active && 'is-on'), type: 'button', role: 'tab', 'aria-selected': tab.key === active, onClick: () => onSelect(tab.key) },
      tab.label, tab.count ? h('span', { className: 'tab-err' }, tab.count) : null)));
}
