import { createElement as h } from 'react';
import { Icon } from '../../../components/Icon.js';
import { TourButton } from '../../../components/TourButton.js';
import { photoProps, useShownEntry } from '../entries.js';

const two = (n) => String(n).padStart(2, '0');

// The menu as a side panel: a list of large buttons beside a photo of the one in question.
export function PanelForm({ entries, tour }) {
  const { shown, follow } = useShownEntry();
  return h('div', { className: 'menuGrid' },
    h('div', { className: 'previewPic', 'aria-hidden': 'true' },
      entries.map((entry, i) => entry.photo ? h('img', { key: entry.key, className: i === shown ? 'shown' : undefined, ...photoProps(entry) }) : null),
      h('span', null, 'TBILISI', h('br'), 'CENTRAL')),
    h('div', { className: 'destinations' },
      entries.map((entry, i) => h('button', { key: entry.key, className: 'route', 'data-entry': entry.key, style: { '--i': i }, ...follow(i), ...entry.action },
        h('span', { className: 'routeIcon' }, h(Icon, { id: entry.icon })),
        h('span', null, entry.title, h('em', null, entry.desc)),
        h('sub', null, two(i + 1)))),
      tour ? h(TourButton) : null));
}
