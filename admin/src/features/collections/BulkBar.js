import { createElement as h } from 'react';
import { useConfirm } from '../../app/DialogProvider.js';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { t } from '../../lib/i18n.js';

// The dark bar that floats under a list while records are ticked: what can be done to all of them
// at once. Which buttons are there depends on the person's rights and on whether this is the bin.
//   onRun(action): 'publish' | 'unpublish' | 'trash' | 'restore' | 'destroy', returns a promise
export function BulkBar({ count, trashed, perms, onRun, onClear }) {
  const confirm = useConfirm();
  const action = (name, label, { kind, icon, ask = null, danger = false } = {}) => h(ActionButton, {
    key: name, kind, icon,
    before: ask ? () => confirm({ title: label, text: ask, danger }) : null,
    action: () => onRun(name),
  }, label);

  return h('div', { className: 'bulkbar', role: 'region', 'aria-label': t('selected', { n: count }) },
    h('b', null, t('selected', { n: count })),
    trashed ? [
      perms.trash ? action('restore', t('restore'), { icon: 'undo' }) : null,
      perms.destroy ? action('destroy', t('destroy'), { icon: 'trash', ask: t('destroyText'), danger: true }) : null,
    ] : [
      perms.publish ? action('publish', t('publish'), { kind: 'primary', icon: 'check' }) : null,
      perms.publish ? action('unpublish', t('unpublish'), { ask: t('unpublishText') }) : null,
      perms.trash ? action('trash', t('toBin'), { icon: 'trash', ask: t('toBinText') }) : null,
    ],
    h(Button, { kind: 'ghost', icon: 'x', small: true, title: t('clear'), onClick: onClear }));
}
