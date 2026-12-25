import { createElement as h } from 'react';
import { Button } from './Button.js';
import { t } from '../lib/i18n.js';

// The line under a table: "26-50 of 180" and the buttons to the pages before and after.
export function Pager({ page, limit, total, onPage }) {
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return h('div', { className: 'table-foot' },
    h('span', { className: 'grow' }, t('rangeOf', { from, to, n: total })),
    h(Button, { small: true, icon: 'chevLeft', disabled: page <= 1, onClick: () => onPage(page - 1) }, t('prev')),
    h(Button, { small: true, disabled: to >= total, onClick: () => onPage(page + 1) }, t('next')));
}
