import { createElement as h } from 'react';
import { ActionButton } from '../../components/ActionButton.js';
import { NoticeBox } from '../../components/NoticeBox.js';
import { t, L } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';

// The boxes above the form: what the record is for, that it is in the bin, what this person may
// and may not do with it, what needs attention, and that a save goes straight to the site.
// Draws nothing when there is nothing to say.
export function Notices({ def, doc, user, isGlobal, trashed, canEdit, perms, onRestore }) {
  const attention = !trashed ? doc.attentionItems || [] : [];
  const boxes = [
    def.siteNote ? h(NoticeBox, { key: 'site', icon: 'info' }, h('span', null, L(def.siteNote))) : null,
    trashed
      ? h(NoticeBox, { key: 'bin', kind: 'warn', icon: 'trash' }, h('span', { className: 'grow' }, t('inBinNotice')),
        perms.trash ? h(ActionButton, { small: true, icon: 'undo', action: onRestore }, t('restore')) : null)
      : !canEdit ? h(NoticeBox, { key: 'readonly', icon: 'lock' }, h('span', null, t('readOnlyRole')))
        : user.role === 'translator' ? h(NoticeBox, { key: 'translator', icon: 'translate' }, h('span', null, t('translatorRole', { langs: (user.locales || []).map((l) => t(l)).join(', ') || '·' })))
          : null,
    attention.length
      ? h(NoticeBox, { key: 'attention', kind: 'warn', icon: 'alert' }, h('span', null,
        h('b', null, `${t('needsAttention')}: `), attention.map((a) => `${t(`attn.${a.code}`)}${a.date ? ` (${fmtDate(a.date)})` : ''}`).join(' · ')))
      : null,
    !def.drafts && canEdit && (isGlobal || def.public) ? h(NoticeBox, { key: 'live', icon: 'info' }, h('span', null, t('liveOnSave'))) : null,
  ].filter(Boolean);
  return boxes.length ? h('div', { className: 'stack', style: { gap: '10px' } }, boxes) : null;
}
