import { createElement as h, useMemo } from 'react';
import { useSession } from './SessionProvider.js';
import { navGroups } from './navItems.js';
import { Icon } from '../components/Icon.js';
import { Dropdown } from '../components/Menu.js';
import { t } from '../lib/i18n.js';
import { initial } from '../lib/format.js';
import { cx } from '../lib/cx.js';

// The dark column on the left: the brand, the sections this person may open, and the person.
//   parts: the pieces of the current address, to mark the section that is open
export function Sidebar({ parts, onSignOut }) {
  const { schema, user, newMessages } = useSession();
  const groups = useMemo(() => navGroups(schema), [schema]);
  const here = parts.slice(0, 2).join('/');
  const isHere = (match) => here === match || here.startsWith(`${match}/`);
  const userMenu = [
    { title: user.email },
    { label: t('account'), ic: 'users', href: '#/account' },
    { sep: true },
    { label: t('signOut'), ic: 'logout', onClick: onSignOut },
  ];

  return h('aside', { className: 'side' },
    h('a', { className: 'side-head', href: '#/' }, h('span', { className: 'brand-mark' }), h('span', null, 'Tbilisi Central', h('small', null, t('appSub')))),
    h('nav', { className: 'side-nav', 'aria-label': t('goTo') },
      h('a', { className: cx('side-link', here === '' && 'is-active'), href: '#/' }, h(Icon, { name: 'home' }), t('dashboard')),
      groups.map((g) => h('div', { key: g.key, className: 'side-group' },
        h('div', { className: 'side-group-title' }, g.label),
        g.items.map((it) => h('a', { key: it.href, className: cx('side-link', isHere(it.match) && 'is-active'), href: it.href },
          h(Icon, { name: it.ic }),
          h('span', { className: 'truncate' }, it.label),
          it.slug === 'contacts' && newMessages ? h('span', { className: 'side-count is-hot' }, newMessages) : null))))),
    h('div', { className: 'side-foot' },
      h(Dropdown, { items: userMenu }, (open) => h('button', { className: 'side-user', type: 'button', onClick: open },
        h('span', { className: 'avatar' }, initial(user.name)),
        h('span', { className: 'grow truncate' }, user.name, h('small', null, t(`role.${user.role}`))),
        h(Icon, { name: 'chevDown', size: 15 })))));
}
