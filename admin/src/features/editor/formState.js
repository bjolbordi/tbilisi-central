// The editor's form state, as pure functions: no React, no browser. The record being edited is
// never changed in place; every edit returns a new copy that shares what did not change, so a
// field redraws only when its own value did.
//
// Paths are the ones the server uses in its error lists: "verification.basis" for a field in a
// group, "exceptions.#3f9a.reason" for a field of the list item whose id is 3f9a. A text kept per
// language adds the language at the end: "description.en".

import { fieldsOfItem } from '../../lib/schema.js';

const NOTHING_DISMISSED = new Set();
const isObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

// ------------------------------------------------------------------ values

// Give every field that holds a container its container, so the form can read and write without
// checking. Works on a fresh copy of the record (see 'load' below) and is what gets saved.
export function normalize(fields, obj) {
  for (const f of fields) {
    if (f.type === 'group') {
      obj[f.name] ||= {};
      normalize(f.fields, obj[f.name]);
    } else if (f.type === 'array' || f.type === 'blocks') {
      obj[f.name] ||= [];
      for (const item of obj[f.name]) normalize(fieldsOfItem(f, item), item);
    } else if (f.localized) {
      obj[f.name] ||= {};
    } else if (f.type === 'intervals') {
      obj[f.name] ||= [];
    }
  }
  return obj;
}

// What a new record starts with: the defaults the schema names.
export function blankData(def) {
  const data = {};
  for (const f of def.fields) if (f.default !== undefined) data[f.name] = structuredClone(f.default);
  return data;
}

// A new item for a list or a block list. The caller supplies the id, so this stays pure.
export function newItem(field, id, blockType = null) {
  const item = { id };
  if (blockType) item.blockType = blockType;
  for (const f of fieldsOfItem(field, item)) {
    if (f.default !== undefined) item[f.name] = structuredClone(f.default);
    else if (f.type === 'boolean') item[f.name] = false;
  }
  return normalize(fieldsOfItem(field, item), item);
}

export function getAt(root, path) {
  let node = root;
  for (const seg of String(path).split('.')) {
    if (node == null) return undefined;
    node = seg[0] === '#' ? (Array.isArray(node) ? node.find((it) => it && it.id === seg.slice(1)) : undefined) : node[seg];
  }
  return node;
}

// A copy of the record with one value replaced. A path into a list item that no longer exists
// changes nothing.
export function setAt(root, path, value) {
  const segs = String(path).split('.');
  const step = (node, i) => {
    if (i === segs.length) return value;
    const seg = segs[i];
    if (seg[0] === '#') {
      if (!Array.isArray(node)) return node;
      const at = node.findIndex((it) => it && it.id === seg.slice(1));
      if (at < 0) return node;
      const next = node.slice();
      next[at] = step(node[at], i + 1);
      return next;
    }
    const obj = isObject(node) ? node : {};
    return { ...obj, [seg]: step(obj[seg], i + 1) };
  };
  return step(root, 0);
}

// ------------------------------------------------------------------- rows

// Every path that has a row of its own on the form: each plain field and each list. A group has no
// row; its fields do.
export function rowPaths(fields, obj, base = '', out = new Set()) {
  for (const f of fields) {
    const path = base ? `${base}.${f.name}` : f.name;
    const value = obj?.[f.name];
    if (f.type === 'group') rowPaths(f.fields, isObject(value) ? value : {}, path, out);
    else if (f.type === 'array' || f.type === 'blocks') {
      out.add(path);
      for (const item of Array.isArray(value) ? value : []) rowPaths(fieldsOfItem(f, item), item, `${path}.#${item.id}`, out);
    } else out.add(path);
  }
  return out;
}

// The row an error belongs to: the exact path, else the nearest parent that has a row.
export function rowFor(paths, path) {
  let p = String(path || '');
  while (p) {
    if (paths.has(p)) return p;
    const cut = p.lastIndexOf('.');
    p = cut < 0 ? '' : p.slice(0, cut);
  }
  return null;
}

// The tab a top-level field sits on. A field that names no tab, or a tab that does not exist,
// goes to the first one; a form without tabs has the single panel "main".
export function tabOfField(def, field) {
  const keys = def.tabs && def.tabs.length ? def.tabs.map((x) => x.key) : null;
  if (!keys) return 'main';
  return keys.includes(field.tab) ? field.tab : keys[0];
}

export function tabOfPath(def, path) {
  const field = def.fields.find((f) => f.name === String(path).split('.')[0]);
  return field ? tabOfField(def, field) : null;
}

// Place the server's errors on the form: for each, the row it shows under and the tab of that row.
export function placeErrors(def, data, errors) {
  const paths = rowPaths(def.fields, data);
  return (errors || []).map((raw) => {
    const row = rowFor(paths, raw.path);
    return { raw, row, tab: row ? tabOfPath(def, row) : null };
  });
}

// ----------------------------------------------------------------- reducer

export function initialForm({ view, tab }) {
  return {
    doc: null,             // the record as the server last sent it
    data: null,            // the copy being edited
    dirty: false,
    refs: {},              // titles and pictures of the records this one points to
    errors: [],            // placed errors of the last refused save (see placeErrors)
    dismissed: NOTHING_DISMISSED, // rows edited since, whose message is put away
    tab,                   // the open tab
    view,                  // { locale, compare }: the content language shown, and the side-by-side one
    reveal: null,          // { row, seq }: the row to bring into view
    reveals: 0,            // counts the rows brought into view, so asking twice for the same row works twice
    loads: 0,              // counts answers from the server, for the parts that ask it again after each
  };
}

export function formReducer(def, state, action) {
  switch (action.type) {
    // A record arrived from the server (first load, after a save, after any other action).
    case 'load':
      return {
        ...state, doc: action.doc, data: normalize(def.fields, structuredClone(action.doc.data || {})), dirty: false,
        refs: { ...(action.doc.refs || {}) }, errors: [], dismissed: NOTHING_DISMISSED, reveal: null, loads: state.loads + 1,
      };
    // One value changed. `path` is where the value lives; `row` is the form row whose message the
    // change puts away (null for a change that answers no message: moving a list item, say).
    case 'set': {
      const dismissed = action.row && state.errors.length && !state.dismissed.has(action.row) ? new Set([...state.dismissed, action.row]) : state.dismissed;
      return { ...state, data: setAt(state.data, action.path, action.value), dirty: true, dismissed, reveal: null };
    }
    // Show every message of the last refused save again.
    case 'remind':
      return state.dismissed.size ? { ...state, dismissed: NOTHING_DISMISSED } : state;
    case 'errors':
      return { ...state, errors: placeErrors(def, state.data, action.errors), dismissed: NOTHING_DISMISSED };
    case 'tab':
      return state.tab === action.key ? state : { ...state, tab: action.key };
    // The messages put away by typing come back with a change of view, as a reminder that the
    // server has not seen a fix yet.
    case 'view':
      return { ...state, view: { ...state.view, ...action.view }, dismissed: NOTHING_DISMISSED };
    case 'reveal': {
      const row = rowFor(rowPaths(def.fields, state.data), action.path);
      if (!row) return state;
      return { ...state, tab: tabOfPath(def, row) || state.tab, reveal: { row, seq: state.reveals + 1 }, reveals: state.reveals + 1 };
    }
    case 'refs':
      return { ...state, refs: { ...state.refs, ...action.refs } };
    default:
      return state;
  }
}

// The message to show under each row: the placed errors, minus the rows edited since.
// `sentence` turns one raw error into text.
export function rowMessages(errors, dismissed, sentence) {
  const byRow = new Map();
  for (const e of errors) {
    if (!e.row || dismissed.has(e.row)) continue;
    const texts = byRow.get(e.row) || [];
    texts.push(sentence(e.raw));
    byRow.set(e.row, texts);
  }
  return new Map([...byRow].map(([row, texts]) => [row, [...new Set(texts)].join(' · ')]));
}
