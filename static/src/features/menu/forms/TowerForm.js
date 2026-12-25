import { createElement as h } from 'react';
import { TourButton } from '../../../components/TourButton.js';
import { photoProps, useShownEntry } from '../entries.js';

export function TowerForm({ entries, tour }) {
  const { shown, follow } = useShownEntry();
  const storey = (entry, i, className) => h('button', { key: entry.key, className: i === shown ? `${className} on` : className, 'data-entry': entry.key, style: { '--i': i }, ...follow(i), ...entry.action },
    entry.photo ? h('img', photoProps(entry)) : null,
    h('span', null, h('b', null, entry.title), h('em', null, entry.desc)));
  const last = entries.length - 1;
  return h('div', { className: 'tower' },
    h('div', { className: 'storeys' }, entries.slice(0, last).map((entry, i) => storey(entry, i, 'storey'))),
    storey(entries[last], last, 'storey broad'),
    tour ? h(TourButton, { className: 'tourBtn column' }) : h('i', { className: 'column' }));
}
