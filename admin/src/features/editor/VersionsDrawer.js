import { createElement as h } from 'react';
import { useConfirm } from '../../app/DialogProvider.js';
import { Drawer } from '../../components/Drawer.js';
import { ActionButton } from '../../components/ActionButton.js';
import { Pill } from '../../components/Pill.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { useLoader } from '../../hooks/useLoader.js';
import { get } from '../../lib/api.js';
import { t, apiErrorText } from '../../lib/i18n.js';
import { fmtDate, relTime } from '../../lib/format.js';

// The saved versions of a record, newest first. An older one can be brought back by those who
// may edit the whole record.
//   url: where the versions are listed    onRestore(version): returns a promise
export function VersionsDrawer({ url, canRestore, onRestore, onClose }) {
  const confirm = useConfirm();
  const { data, error } = useLoader(() => get(url), [url]);
  let body;
  if (error) body = h(EmptyState, { icon: 'alert', title: apiErrorText(error) });
  else if (!data) body = h(SkeletonRows, { n: 5 });
  else if (!data.items.length) body = h(EmptyState, { icon: 'history', title: t('noVersions') });
  else {
    body = h('ul', { className: 'activity', style: { padding: '0' } }, data.items.map((v, i) => h('li', { key: v.id, style: { alignItems: 'center' } },
      h('span', { className: 'grow' }, h('b', null, t(`ver.${v.kind}`)), ` · ${v.createdBy || 'system'}`,
        h('div', { className: 'muted', style: { fontSize: '12px' } }, `${fmtDate(v.createdAt, true)} · ${relTime(v.createdAt)}`)),
      i === 0 ? h(Pill, { plain: true }, t('versionCurrent'))
        : canRestore ? h(ActionButton, {
          small: true, icon: 'undo',
          before: () => confirm({ title: t('versionRestore'), text: t('versionRestoreText'), confirm: t('versionRestore') }),
          action: () => onRestore(v),
        }, t('restore')) : null)));
  }
  return h(Drawer, { title: t('versions'), onClose }, h('div', null, body));
}
