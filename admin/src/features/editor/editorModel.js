// Small questions the editor asks about a record. Pure: no React, no browser.

import { t, L, getLang } from '../../lib/i18n.js';

// The key of a collection's address pattern in schema.routes, where it differs from the slug.
const ROUTE_KEY = { categories: 'category' };

// Collections whose records are pointed to by others: their editor lists where they are used.
export const SHOWS_USAGE = new Set(['media', 'categories', 'floors', 'schedules']);

// The pattern of a record's address on the site ("/{locale}/stores/{slug}"), or null.
export const routeOf = (schema, collection) => schema.routes[ROUTE_KEY[collection] || collection] || null;

// A moment as the value of an <input type="datetime-local">, in the browser's own time zone.
export function toLocalInput(iso) {
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// The heading of the editor: the record's name in the interface language, with a fallback for a
// record that has none yet.
export function titleOf({ def, data, isGlobal, isNew, defaultLocale }) {
  if (isGlobal) return L(def.label);
  const v = data?.[def.titleField];
  const text = v && typeof v === 'object' ? v[getLang()] || v[defaultLocale] || Object.values(v).find(Boolean) || '' : v == null ? '' : String(v);
  return text || (isNew ? t('newItem', { name: L(def.singular).toLowerCase() }) : t('untitled'));
}

// The text a record's address is made from when no address was typed in.
export function slugSourceOf(def, data, defaultLocale) {
  const src = def.slugFrom ? data[def.slugFrom] : null;
  return src && typeof src === 'object' ? src.en || src[defaultLocale] || '' : src || '';
}

// "description.en" as people read it: "Description (EN)".
export function changedFieldName(path, locales, labelFor) {
  const segs = String(path).split('.');
  const loc = locales.includes(segs[segs.length - 1]) ? segs.pop() : null;
  return `${labelFor(segs.join('.'))}${loc ? ` (${loc.toUpperCase()})` : ''}`;
}

// One problem found by the server, as a line: "EN: too long (max 160)".
export const problemText = (e, sentence) => `${e.locale ? `${e.locale.toUpperCase()}: ` : ''}${sentence(e)}`;
