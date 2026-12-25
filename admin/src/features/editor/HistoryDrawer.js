import { createElement as h } from 'react';
import { Drawer } from '../../components/Drawer.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { useLoader } from '../../hooks/useLoader.js';
import { get } from '../../lib/api.js';
import { t, apiErrorText } from '../../lib/i18n.js';
import { fmtDate, relTime, actionText } from '../../lib/format.js';
import { changedFieldName } from './editorModel.js';

// Everything that was done to a record, newest first: who, what, and which fields changed.
//   url: where the history is listed    locales: the content languages    labelFor(path): a field's name
export function HistoryDrawer({ url, locales, labelFor, onClose }) {
  const { data, error } = useLoader(() => get(url), [url]);
  let body;
  if (error) body = h(EmptyState, { icon: 'alert', title: apiErrorText(error) });
  else if (!data) body = h(SkeletonRows, { n: 5 });
  else if (!data.items.length) body = h(EmptyState, { icon: 'history', title: t('noHistory') });
  else {
    const small = { fontSize: '12px' };
    body = h('ul', { className: 'activity', style: { padding: '0' } }, data.items.map((a, i) => h('li', { key: a.id ?? i },
      h('span', { className: 'grow' }, actionText({ userName: a.userName, action: a.action, title: '' }),
        a.detail?.changed?.length ? h('div', { className: 'muted', style: small }, `${t('changedFields')}: ${[...new Set(a.detail.changed.map((p) => changedFieldName(p, locales, labelFor)))].join(', ')}`) : null,
        a.detail?.at ? h('div', { className: 'muted', style: small }, fmtDate(a.detail.at, true)) : null),
      h('time', { title: fmtDate(a.at, true) }, relTime(a.at)))));
  }
  return h(Drawer, { title: t('history'), onClose }, h('div', null, body));
}
