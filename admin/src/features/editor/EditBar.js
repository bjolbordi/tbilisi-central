import { createElement as h } from 'react';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { Dropdown } from '../../components/Menu.js';
import { Icon } from '../../components/Icon.js';
import { Pill } from '../../components/Pill.js';
import { statusOf } from '../../components/StatusPill.js';
import { t, L } from '../../lib/i18n.js';
import { fmtDate } from '../../lib/format.js';

// The pills beside the title: in the bin, unsaved changes, or the record's status, and the moment
// a publication is planned for.
function RecordPills({ doc, def, dirty, isNew, trashed }) {
  const status = statusOf(doc, def) || (doc.updatedAt ? { kind: 'ok', label: t('status.saved') } : null);
  return h('span', { className: 'row' },
    trashed ? h(Pill, { kind: 'bad' }, t('bin'))
      : dirty ? h(Pill, { kind: 'warn' }, t('unsaved'))
        : !isNew && status ? h(Pill, { kind: status.kind }, status.label) : null,
    doc.publishAt && !trashed ? h(Pill, { kind: 'info' }, `${t('status.scheduled')}: ${fmtDate(doc.publishAt, true)}`) : null);
}

// The bar on top of the editor: the way back to the list, the record's name and state, and the
// buttons Save, Publish and "more".
//   moreItems(): the entries of the "more" menu, made when it opens
export function EditBar({ def, doc, title, isGlobal, isNew, trashed, canEdit, dirty, perms, listHash, onSave, onPublish, moreItems }) {
  const pills = h(RecordPills, { doc, def, dirty, isNew, trashed });
  return h('div', { className: 'edit-bar' },
    h('div', { className: 'grow', style: { minWidth: '220px' } },
      isGlobal ? null : h('div', { className: 'crumbs' }, h('a', { href: trashed ? `${listHash}?trashed=1` : listHash }, L(def.label)), h(Icon, { name: 'chevRight', size: 13 }), pills),
      h('div', { className: 'row' }, h('h1', { className: 'edit-title truncate' }, title), isGlobal ? pills : null)),
    // Without drafts a save goes straight to the site, so Save is the main button.
    canEdit ? h(ActionButton, { kind: def.drafts ? '' : 'primary', icon: 'save', disabled: !dirty && !isNew, action: onSave }, t('save')) : null,
    def.drafts && perms.publish && !trashed
      ? h(ActionButton, { kind: 'primary', icon: 'check', disabled: !(dirty || isNew || doc.status !== 'published' || doc.dirty), action: onPublish },
        doc.status === 'published' ? t('publishChanges') : t('publish'))
      : null,
    isNew ? null : h(Dropdown, { items: moreItems, width: 240 }, (open) => h(Button, { icon: 'dots', title: t('more'), onClick: open })));
}
