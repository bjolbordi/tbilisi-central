import { createElement as h } from 'react';
import { FieldRow } from './FieldRow.js';
import { GroupField } from './GroupField.js';
import { ListField } from './ListField.js';

// The fields that show records chosen elsewhere, and so need to know their names and pictures.
const SHOWS_RECORDS = new Set(['relation', 'media']);

// The rows for a set of fields: of the record itself, of a group, or of one list item. A group
// and a list draw their own fields through this again, which is why this file and theirs import
// each other.
//   obj: the object the fields' values live in    base: its path ("" for the record itself)
//   roles: a limit inherited from the group or list around these fields
//   messages: Map(row path -> text)    reveal: { row, seq } or null
//   slugSource: the text the record's address is made from; given for the record's own fields only,
//   so typing a name does not redraw every group and list
export function FieldList({ fields, obj, base, roles, env, messages, reveal, refs, slugSource = null }) {
  return fields.map((field) => {
    const path = base ? `${base}.${field.name}` : field.name;
    const value = obj?.[field.name];
    const limit = field.roles || roles;
    // Only the row asked for, and the containers on the way to it, hear about it.
    const mine = reveal && (reveal.row === path || reveal.row.startsWith(`${path}.`)) ? reveal : null;
    if (field.type === 'group') return h(GroupField, { key: field.name, field, value, path, roles: limit, env, messages, reveal: mine, refs });
    if (field.type === 'array' || field.type === 'blocks') return h(ListField, { key: field.name, field, value, path, roles: limit, env, messages, reveal: mine, refs });
    return h(FieldRow, {
      key: field.name, field, value, path, roles: limit, env,
      shown: !field.showIf || obj?.[field.showIf.field] === field.showIf.equals,
      message: messages.get(path) || null,
      reveal: mine,
      refs: SHOWS_RECORDS.has(field.type) ? refs : null,
      slugSource: field.type === 'slug' ? slugSource : null,
    });
  });
}
