import { createElement as h } from 'react';
import { Table, OpenRow } from '../../components/Table.js';
import { Icon } from '../../components/Icon.js';
import { t } from '../../lib/i18n.js';
import { Cell, columnLabel, isSortable } from './Cell.js';

// A column heading. A sortable one is a button: the first press sorts A to Z, the next Z to A.
function Heading({ def, col, sort, onSort }) {
  const up = sort === col;
  const down = sort === `-${col}`;
  return h('th', { 'aria-sort': up ? 'ascending' : down ? 'descending' : undefined },
    isSortable(def, col)
      ? h('button', { type: 'button', onClick: () => onSort(up ? `-${col}` : col) }, columnLabel(def, col), up ? h(Icon, { name: 'up', size: 13 }) : down ? h(Icon, { name: 'down', size: 13 }) : null)
      : columnLabel(def, col));
}

// The records of a collection as a table. A row opens its record; the boxes in front (for those
// who may publish or bin) pick records for the bar of bulk actions.
//   selected: Set of ids    onSelect(ids, on)    sort: the sort in force, "-name" for descending
export function RecordTable({ def, data, config, trashed, canSelect, selected, onSelect, sort, onSort, onOpen }) {
  const columns = (def.list?.columns || ['title']).filter((c) => !(trashed && c === 'status'));
  const allOn = data.items.every((i) => selected.has(i.id));
  const head = [
    canSelect ? h('th', { key: '#', className: 'col-check' },
      h('input', { type: 'checkbox', checked: allOn, 'aria-label': t('selectAll'), onChange: (e) => onSelect(data.items.map((i) => i.id), e.target.checked) })) : null,
    ...columns.map((c) => h(Heading, { key: c, def, col: c, sort, onSort })),
  ];
  return h(Table, { head }, data.items.map((it) => h(OpenRow, { key: it.id, className: selected.has(it.id) ? 'is-selected' : '', onOpen: () => onOpen(it) },
    canSelect ? h('td', { className: 'col-check' },
      h('input', { type: 'checkbox', checked: selected.has(it.id), 'aria-label': it.title, onChange: (e) => onSelect([it.id], e.target.checked) })) : null,
    columns.map((c) => h('td', { key: c }, h(Cell, { item: it, col: c, def, refs: data.refs, config, trashed }))))));
}
