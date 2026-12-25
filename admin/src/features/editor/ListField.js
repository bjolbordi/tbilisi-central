import { createElement as h, memo, useEffect, useRef, useState } from 'react';
import { Button } from '../../components/Button.js';
import { Dropdown } from '../../components/Menu.js';
import { Icon } from '../../components/Icon.js';
import { FieldError } from '../../components/Field.js';
import { t, L } from '../../lib/i18n.js';
import { cx } from '../../lib/cx.js';
import { fieldsOfItem } from '../../lib/schema.js';
import { newItem } from './formState.js';
import { mayRestructure } from './permissions.js';
import { useReveal } from './useReveal.js';
import { FieldList } from './FieldList.js';

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('');

// What an item is called in its closed state: the field the schema names, else its first field.
function labelOf(field, item, env) {
  const key = field.itemLabel || fieldsOfItem(field, item)[0]?.name;
  const v = key ? item[key] : null;
  const text = v && typeof v === 'object' ? v[env.view.locale] || v[env.defaultLocale] : v;
  return text ? String(text).slice(0, 80) : t('untitled');
}

// One item: a head that opens and closes it and carries the move and remove buttons, and its fields.
function Item({ field, item, path, roles, env, messages, reveal, refs, open, first, last, canChange, onToggle, onMove, onRemove }) {
  const toggle = (e) => { if (!e.target.closest('button')) onToggle(); };
  return h('div', { className: cx('item', !open && 'is-closed'), 'data-item': item.id },
    h('div', { className: 'item-head', onClick: toggle },
      h('span', { className: 'chev' }, h(Icon, { name: 'chevDown', size: 16 })),
      field.type === 'blocks' ? h('span', { className: 'item-type' }, L(field.blocks[item.blockType]?.label)) : null,
      h('b', { className: 'truncate' }, labelOf(field, item, env)),
      canChange ? h(Button, { kind: 'ghost', icon: 'up', small: true, title: t('moveUp'), disabled: first, onClick: () => onMove(-1) }) : null,
      canChange ? h(Button, { kind: 'ghost', icon: 'down', small: true, title: t('moveDown'), disabled: last, onClick: () => onMove(1) }) : null,
      canChange ? h(Button, { kind: 'ghost', icon: 'trash', small: true, title: t('remove'), onClick: onRemove }) : null),
    h('div', { className: 'item-body' },
      h('div', { className: 'form is-nested' },
        h(FieldList, { fields: fieldsOfItem(field, item), obj: item, base: `${path}.#${item.id}`, roles, env, messages, reveal, refs }))));
}

// A list of items with the same fields (an "array"), or of blocks, where each item has the fields
// of its block type. Items can be added, removed and moved by those who may change the structure.
// A long list starts with its items closed, to keep the page short.
export const ListField = memo(function ListField({ field, value, path, roles, env, messages, reveal, refs }) {
  const list = value || [];
  const isBlocks = field.type === 'blocks';
  const canChange = mayRestructure(env, roles);
  const full = !!field.maxItems && list.length >= field.maxItems;
  const ref = useRef(null);
  // Items opened or closed by hand: Map(id -> open). The others follow the list's length.
  const [byHand, setByHand] = useState(() => new Map());
  const [justAdded, setJustAdded] = useState(null);

  const [revealSeen, setRevealSeen] = useState(0);

  // The row asked into view is either this list itself or a field of one of its items. An item
  // that holds it is opened here, while drawing, so the field is there to scroll to once drawn.
  const revealedItem = reveal && reveal.row !== path ? list.find((it) => reveal.row.startsWith(`${path}.#${it.id}.`))?.id ?? null : null;
  if (revealedItem != null && reveal.seq !== revealSeen) {
    setRevealSeen(reveal.seq);
    setByHand((old) => new Map(old).set(revealedItem, true));
  }
  useReveal(ref, reveal && reveal.row === path ? reveal : null);
  // The cursor goes into a new item's first field.
  useEffect(() => {
    if (justAdded == null) return;
    ref.current?.querySelector(`[data-item="${justAdded}"] input, [data-item="${justAdded}"] textarea`)?.focus();
    setJustAdded(null);
  }, [justAdded]);

  const isOpen = (item) => (byHand.has(item.id) ? byHand.get(item.id) : list.length <= 2);
  // A change of structure answers no field's message, so it puts none away (the null).
  const store = (next) => env.set(null, path, next);
  const move = (i, by) => { const next = list.slice(); next.splice(i + by, 0, next.splice(i, 1)[0]); store(next); };
  const add = (blockType = null) => {
    if (full) return;
    const item = newItem(field, newId(), blockType);
    setByHand((old) => new Map(old).set(item.id, true));
    setJustAdded(item.id);
    store([...list, item]);
  };

  const adder = !canChange || full ? null : isBlocks
    ? h(Dropdown, { items: Object.entries(field.blocks).map(([key, b]) => ({ label: L(b.label), onClick: () => add(key) })) },
      (open) => h(Button, { icon: 'plus', small: true, onClick: open }, t('addBlock')))
    : h(Button, { icon: 'plus', small: true, onClick: () => add() }, t('addItem'));

  return h('div', { ref, className: 'field', 'data-path': path },
    h('div', { className: 'field-label' },
      h('span', null, L(field.label)),
      field.required ? h('span', { className: 'req' }, '*') : null,
      field.maxItems ? h('span', { className: 'count' }, `${list.length}/${field.maxItems}`) : null),
    field.help ? h('div', { className: 'field-help', style: { margin: '0 0 8px' } }, L(field.help)) : null,
    h('div', { className: 'items' },
      list.length ? null : h('div', { className: 'muted', style: { padding: '4px 2px' } }, t('noItems')),
      list.map((item, i) => h(Item, {
        key: item.id ?? i, field, item, path, roles, env, messages, refs,
        reveal: item.id === revealedItem ? reveal : null,
        open: isOpen(item), first: i === 0, last: i === list.length - 1, canChange,
        onToggle: () => setByHand((old) => new Map(old).set(item.id, !isOpen(item))),
        onMove: (by) => move(i, by),
        onRemove: () => store(list.filter((_, at) => at !== i)),
      }))),
    h('div', { style: { marginTop: '10px' } }, adder),
    h(FieldError, { message: messages.get(path) || null }));
});
