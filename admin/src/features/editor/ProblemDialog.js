import { createElement as h } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { Modal } from '../../components/Modal.js';
import { Button } from '../../components/Button.js';
import { Icon } from '../../components/Icon.js';
import { t, L } from '../../lib/i18n.js';

// Someone else saved the record while it was open here. Stay (and keep what was typed, unsaved),
// or take their version.
function ConflictDialog({ name, onReload, onClose }) {
  return h(Modal, {
    title: t('conflict'), onClose,
    footer: [
      h(Button, { key: 'stay', onClick: onClose }, t('stay')),
      h(Button, { key: 'reload', kind: 'primary', onClick: () => { onClose(); onReload(); } }, t('reload')),
    ],
  }, h('p', { className: 'muted' }, t('conflictText', { name })));
}

// The record cannot go while others point to it: here they are, each a link.
function ReferencedDialog({ references, onClose }) {
  const { schema } = useSession();
  return h(Modal, { title: t('err.referenced'), onClose, footer: h(Button, { onClick: onClose }, t('close')) },
    h('div', { className: 'stack' },
      h('p', { className: 'muted' }, t('referenced')),
      h('ul', { className: 'card-list', style: { padding: '0' } }, references.map((r, i) => h('li', { key: i },
        h('a', { href: r.global ? `#/g/${r.global}` : `#/c/${r.collection}/${r.id}` },
          h(Icon, { name: r.global ? 'gear' : schema.collections[r.collection]?.icon || 'file', size: 16 }),
          h('span', { className: 'grow truncate' }, r.title || t('untitled')),
          h('span', { className: 'muted' }, r.global ? '' : L(schema.collections[r.collection]?.singular))))))));
}

// The dialog for a refusal that a short message cannot cover.
//   problem: { type: 'conflict', name } | { type: 'referenced', references }
export function ProblemDialog({ problem, onReload, onClose }) {
  return problem.type === 'conflict'
    ? h(ConflictDialog, { name: problem.name, onReload, onClose })
    : h(ReferencedDialog, { references: problem.references, onClose });
}
