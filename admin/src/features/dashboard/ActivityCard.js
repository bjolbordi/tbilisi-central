import { createElement as h } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { Icon } from '../../components/Icon.js';
import { Button } from '../../components/Button.js';
import { t } from '../../lib/i18n.js';
import { fmtDate, relTime, actionText } from '../../lib/format.js';

// The latest changes by anyone, newest first, with a link to the full log for those who may read it.
export function ActivityCard({ activity }) {
  const { schema } = useSession();
  return h('section', { className: 'card' },
    h('div', { className: 'card-head' }, h(Icon, { name: 'history', size: 17 }), h('h3', { className: 'grow' }, t('recent')),
      schema.permissions.audit ? h(Button, { href: '#/audit', kind: 'ghost', small: true }, t('audit')) : null),
    h('ul', { className: 'activity' }, activity.map((a, i) => h('li', { key: i },
      h('span', { className: 'grow' }, actionText(a)), h('time', { title: fmtDate(a.at, true) }, relTime(a.at))))));
}
