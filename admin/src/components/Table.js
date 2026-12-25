import { createElement as h } from 'react';

// A table in a frame that scrolls sideways on a narrow screen.  head: the <th> cells.
export function Table({ head, children }) {
  return h('div', { className: 'table-wrap' },
    h('table', { className: 'table' }, h('thead', null, h('tr', null, head)), h('tbody', null, children)));
}

// A row that opens something: by a click anywhere except on the controls inside it (`except` is
// a selector for those), or by Enter while the row itself has the focus.
export function OpenRow({ onOpen, except = 'input, a, button', className, children }) {
  return h('tr', {
    className, tabIndex: 0,
    onClick: (e) => { if (!e.target.closest(except)) onOpen(); },
    onKeyDown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(); },
  }, children);
}
