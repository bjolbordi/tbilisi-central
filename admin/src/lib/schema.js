// Questions about a collection's or a global's definition, as the server sends it in /schema.

import { L } from './i18n.js';

// Does any field, however deep, hold one text per language?
export const hasLocalized = (fields) => fields.some((f) => f.localized
  || (f.fields && hasLocalized(f.fields))
  || (f.blocks && Object.values(f.blocks).some((b) => hasLocalized(b.fields))));

// The field at "verification.verified" and the like. Null when there is none.
export function fieldByPath(def, path) {
  let fields = def.fields;
  let field = null;
  for (const seg of String(path).split('.')) {
    field = fields.find((f) => f.name === seg);
    if (!field) return null;
    fields = field.fields || [];
  }
  return field;
}

// A field path as people read it: "Verification / Basis". Item markers ("#ab12") are skipped.
export function labelForPath(def, path) {
  const names = [];
  let fields = def.fields;
  for (const seg of String(path || '').split('.')) {
    if (seg[0] === '#') continue;
    const f = fields.find((x) => x.name === seg);
    if (!f) break;
    names.push(L(f.label));
    fields = f.fields || (f.blocks ? Object.values(f.blocks).flatMap((b) => b.fields) : []);
  }
  return names.join(' / ') || path;
}

// The fields of one list item: a block has its own set, picked by its type.
export const fieldsOfItem = (field, item) => (field.type === 'blocks' ? field.blocks[item.blockType]?.fields || [] : field.fields);
