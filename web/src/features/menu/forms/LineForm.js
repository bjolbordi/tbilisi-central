import { createElement as h } from 'react';
import { Icon } from '../../../components/Icon.js';
import { TourButton } from '../../../components/TourButton.js';
import { photoProps, useShownEntry } from '../entries.js';

// The line shifts sideways once, after this many stops.
const BEND = 3;
const NEAR = 20;
const FAR = 68;
const place = (i) => (i < BEND ? NEAR : FAR);

// The menu as a railway line: the sections are its stops, the 3D tour is where it ends, and a train
// goes to the stop in question while the view in its window passes along.
export function LineForm({ entries, tour }) {
  const { shown, follow } = useShownEntry();
  const count = entries.length + (tour ? 1 : 0);
  const middle = (i) => i * 100 + 50;
  const points = Array.from({ length: count }, (_, i) => i).flatMap((i) => (i === BEND
    // The bend itself, kept clear of the stops above and below it.
    ? [[NEAR, middle(i) - 74], [FAR, middle(i) - 26], [FAR, middle(i)]]
    : [[place(i), middle(i)]]));
  const at = (i) => ({ '--x': `${place(i)}px`, '--i': i });
  return h('div', { className: 'journey' },
    h('div', { className: 'stops', style: { '--count': count } },
      h('svg', { className: 'track', 'aria-hidden': 'true', viewBox: `0 0 ${FAR + NEAR} ${count * 100}`, preserveAspectRatio: 'none' },
        h('polyline', { points: points.map((p) => p.join()).join(' '), pathLength: 1 })),
      entries.map((entry, i) => h('button', { key: entry.key, className: i === shown ? 'stop on' : 'stop', 'data-entry': entry.key, style: at(i), ...follow(i), ...entry.action },
        h('span', null, h('b', null, entry.title), h('em', null, entry.desc)),
        entry.photo ? h('img', photoProps(entry)) : null)),
      tour ? h('div', { className: 'stop terminus', style: at(entries.length) }, h(TourButton)) : null,
      h('i', { className: 'train', style: at(shown), 'aria-hidden': 'true' }, h(Icon, { id: 'train' }))),
    h('div', { className: 'window', 'aria-hidden': 'true' },
      h('div', { className: 'passing', style: { transform: `translateX(${-100 * shown}%)` } },
        entries.map((entry) => h('div', { key: entry.key }, entry.photo ? h('img', photoProps(entry)) : null)))));
}
