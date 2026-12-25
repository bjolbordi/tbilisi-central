import { createElement as h } from 'react';
import { Icon } from '../../components/Icon.js';
import { Pill } from '../../components/Pill.js';
import { StatusPill } from '../../components/StatusPill.js';
import { LangBadges } from '../../components/LangBadges.js';
import { t, L, getLang } from '../../lib/i18n.js';
import { fmtDate, relTime } from '../../lib/format.js';
import { fieldByPath } from '../../lib/schema.js';

// Columns every collection can show, which are not fields of the record.
const BUILT_IN = ['title', 'status', 'translation', 'updatedAt', 'createdAt'];

export const columnLabel = (def, col) => (BUILT_IN.includes(col) ? t(`col.${col}`) : L(fieldByPath(def, col)?.label) || col);

// The server can sort by the name, by the two dates, and by a plain top-level field.
export function isSortable(def, col) {
  if (col === 'title' || col === 'updatedAt' || col === 'createdAt') return true;
  const f = fieldByPath(def, col);
  return !col.includes('.') && ['select', 'number', 'date', 'text'].includes(f?.type) && !f?.localized;
}

// The name of a record with, for tenants and photos, its picture (or its first letter) in front.
function TitleCell({ item, def, refs, trashed }) {
  const isMedia = def.slug === 'media';
  const picture = item.cols.logo ? refs[item.cols.logo]?.url : isMedia ? item.cols.url : null;
  return h('div', { className: 'cell-title' },
    isMedia || def.slug === 'tenants'
      ? h('span', { className: 'thumb' }, picture ? h('img', { src: picture, alt: '', loading: 'lazy' }) : (item.title || '?').trim()[0]?.toUpperCase())
      : null,
    h('span', { className: 'grow', style: { minWidth: 0 } },
      h('b', null, item.title || t('untitled')),
      item.publishAt ? h('small', null, `${t('status.scheduled')}: ${fmtDate(item.publishAt, true)}`) : null),
    item.attention && !trashed ? h('span', { className: 'dot-attn', title: t('needsAttention') }) : null);
}

// What one column shows for one record of a list.
//   item: a row of the list answer    col: the column's key    refs: titles of related records
export function Cell({ item, col, def, refs, config, trashed }) {
  if (col === 'title') return h(TitleCell, { item, def, refs, trashed });
  if (col === 'status') return h(StatusPill, { item, def });
  if (col === 'translation') return h(LangBadges, { trState: item.trState, locales: config.locales.filter((l) => l !== config.defaultLocale) });
  if (col === 'updatedAt') return h('span', { className: 'muted nowrap', title: `${fmtDate(item.updatedAt, true)} · ${item.updatedBy || ''}` }, relTime(item.updatedAt));
  if (col === 'createdAt') return h('span', { className: 'muted nowrap', title: fmtDate(item.createdAt, true) }, relTime(item.createdAt));
  const f = fieldByPath(def, col);
  const v = item.cols[col];
  if (!f) return null;
  if (f.type === 'boolean') return v ? h(Pill, { kind: 'ok', plain: true }, h(Icon, { name: 'check', size: 13 }), t('yes')) : h('span', { className: 'muted' }, t('no'));
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return h('span', { className: 'muted' }, '·');
  if (f.options) return [].concat(v).map((x) => L(f.options.find((o) => o.value === x)?.label) || x).join(', ');
  if (f.type === 'relation') return [].concat(v).map((id) => refs[id]?.title || '?').join(', ');
  if (f.localized) return h('span', { className: 'truncate', style: { display: 'inline-block', maxWidth: '320px' } }, v[getLang()] || v[config.defaultLocale] || '');
  if (f.type === 'date') return h('span', { className: 'nowrap' }, fmtDate(v));
  return String(v);
}
