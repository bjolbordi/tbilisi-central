import { createElement as h } from 'react';
import { TourButton } from '../../../components/TourButton.js';
import { photoProps, useShownEntry } from '../entries.js';

// The menu as the canopy over the entrance: tall ribs hanging from one lit edge, curving in at the
// bottom, with light in the gaps between them. The rib in question comes down lower than the rest.
export function CanopyForm({ entries, tour }) {
  const { shown, follow } = useShownEntry();
  const count = entries.length + (tour ? 1 : 0);
  // Ribs left of the middle curve to the right, those right of it to the left.
  const side = (i) => (i < Math.floor(count / 2) ? 'fromLeft' : 'fromRight');
  return h('div', { className: 'canopy' },
    entries.map((entry, i) => h('button', { key: entry.key, className: `rib ${side(i)}${i === shown ? ' on' : ''}`, 'data-entry': entry.key, style: { '--i': i }, ...follow(i), ...entry.action },
      entry.photo ? h('img', photoProps(entry)) : null,
      h('span', null, h('b', null, entry.title), h('em', null, entry.desc)))),
    tour ? h(TourButton, { className: `tourBtn rib ${side(count - 1)}`, style: { '--i': entries.length } }) : null);
}
