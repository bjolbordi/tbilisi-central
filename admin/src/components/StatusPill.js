import { createElement as h } from 'react';
import { Pill } from './Pill.js';
import { t } from '../lib/i18n.js';

// Where a record stands between "draft" and "on the site": the pill's colour and its words.
// Collections without drafts have no such state, and the answer is null.
export function statusOf(item, def) {
  if (!def.drafts) return null;
  if (item.status === 'draft') return { kind: '', label: t('status.draft') };
  if (item.dirty) return { kind: 'warn', label: t('status.changedShort') };
  if (def.public && !item.isPublic) return { kind: 'warn', label: t('status.notLive') };
  return { kind: 'ok', label: t('status.published') };
}

export function StatusPill({ item, def }) {
  const status = statusOf(item, def);
  return status ? h(Pill, { kind: status.kind }, status.label) : null;
}
