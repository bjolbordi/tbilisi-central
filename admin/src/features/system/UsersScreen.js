import { createElement as h, Fragment, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useRouter } from '../../app/RouterProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { useConfirm } from '../../app/DialogProvider.js';
import { PageHead } from '../../components/PageHead.js';
import { PageError } from '../../components/PageError.js';
import { Button } from '../../components/Button.js';
import { Icon } from '../../components/Icon.js';
import { Pill } from '../../components/Pill.js';
import { Dropdown } from '../../components/Menu.js';
import { EmptyState } from '../../components/EmptyState.js';
import { SkeletonRows } from '../../components/Skeleton.js';
import { Table, OpenRow } from '../../components/Table.js';
import { useLoader } from '../../hooks/useLoader.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { get, put, forbidden } from '../../lib/api.js';
import { t, apiErrorText } from '../../lib/i18n.js';
import { fmtDate, relTime, initial } from '../../lib/format.js';
import { UserDialog } from './UserDialog.js';
import { PasswordDialog } from './PasswordDialog.js';

// One account in the list: who, their role, when they last signed in, and whether the account
// is on. The row opens the account for those who manage it; one's own row leads to "my account".
function UserRow({ person, isMe, actions, onOpen }) {
  return h(OpenRow, { className: person.active ? '' : 'is-off', except: 'button, a', onOpen },
    h('td', null, h('div', { className: 'cell-title' },
      h('span', { className: 'avatar' }, initial(person.name)),
      h('span', { className: 'grow', style: { minWidth: 0 } },
        h('b', null, person.name, isMe ? h('span', { className: 'muted', style: { fontWeight: 400 } }, ` (${t('you')})`) : null),
        h('small', null, person.email)))),
    h('td', null,
      h(Pill, { plain: true, kind: person.role === 'owner' ? 'accent' : '' }, t(`role.${person.role}`)),
      person.role === 'translator'
        ? h('span', { className: 'row', style: { gap: '4px', marginTop: '4px' } }, (person.locales || []).map((l) => h('span', { key: l, className: 'lang' }, l))) : null),
    h('td', null, person.lastLoginAt
      ? h('span', { className: 'muted nowrap', title: fmtDate(person.lastLoginAt, true) }, relTime(person.lastLoginAt))
      : h('span', { className: 'muted' }, t('never'))),
    h('td', null, !person.active ? h(Pill, null, t('inactive')) : person.locked ? h(Pill, { kind: 'warn' }, t('locked')) : h(Pill, { kind: 'ok' }, t('active'))),
    h('td', { style: { textAlign: 'right', width: '56px' } },
      actions.length ? h(Dropdown, { items: actions, width: 220 }, (open) => h(Button, { kind: 'ghost', icon: 'dots', small: true, title: t('more'), onClick: open })) : null));
}

// Staff accounts: who may sign in and what each may do. Also the way to download everything.
export function UsersScreen() {
  const { schema, user } = useSession();
  const { navigate } = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const perms = schema.permissions;
  const allowed = !!perms.users;
  const { data, error, reload } = useLoader(() => get('/users'), [], { enabled: allowed });
  const [dialog, setDialog] = useState(null);   // { type: 'edit' | 'password', person }
  useDocumentTitle(t('users'));
  if (!allowed) return h(PageError, { error: forbidden() });

  const patch = async (person, input) => {
    try { await put(`/users/${person.id}`, input); toast(t('saved')); reload(); } catch (err) { toast(apiErrorText(err), 'bad'); }
  };
  const deactivate = async (person) => {
    if (await confirm({ title: `${t('deactivate')}: ${person.name}`, text: t('deactivateText'), confirm: t('deactivate'), danger: true })) patch(person, { active: false });
  };
  const actionsFor = (person) => {
    if (!person.canManage) return [];
    return [
      { label: t('edit'), ic: 'edit', onClick: () => setDialog({ type: 'edit', person }) },
      { label: t('resetPassword'), ic: 'lock', onClick: () => setDialog({ type: 'password', person }) },
      person.locked ? { label: t('unlock'), ic: 'check', onClick: () => patch(person, { unlock: true }) } : null,
      { sep: true },
      person.active
        ? { label: t('deactivate'), ic: 'x', danger: true, onClick: () => deactivate(person) }
        : { label: t('activate'), ic: 'check', onClick: () => patch(person, { active: true }) },
    ].filter(Boolean);
  };
  const open = (person) => {
    if (person.canManage) setDialog({ type: 'edit', person });
    else if (person.id === user.id) navigate('#/account');
  };

  let body;
  if (error) body = h(EmptyState, { icon: 'alert', title: apiErrorText(error) });
  else if (!data) body = h(SkeletonRows, { n: 5 });
  else {
    body = h(Fragment, null,
      h(Table, { head: [t('name'), t('role'), t('lastLogin'), t('state'), ''].map((label, i) => h('th', { key: i }, label)) },
        data.items.map((person) => h(UserRow, { key: person.id, person, isMe: person.id === user.id, actions: actionsFor(person), onOpen: () => open(person) }))),
      // What each role may do, as a reminder under the list.
      h('div', { className: 'card-foot' }, h('dl', { className: 'kv', style: { gridTemplateColumns: 'minmax(120px, auto) minmax(0, 1fr)' } },
        schema.roles.map((r) => [h('dt', { key: `${r}:t` }, h('b', null, t(`role.${r}`))), h('dd', { key: `${r}:d`, className: 'muted', style: { textAlign: 'left' } }, t(`roleHelp.${r}`))]))));
  }

  return h(Fragment, null,
    h(PageHead, { title: t('users'), sub: t('usersIntro') },
      h('a', { className: 'btn', href: '/api/admin/export', download: '' }, h(Icon, { name: 'download', size: 17 }), t('exportAll')),
      perms.manageRoles.length ? h(Button, { kind: 'primary', icon: 'plus', onClick: () => setDialog({ type: 'edit', person: null }) }, t('newUser')) : null),
    h('div', { className: 'card' }, body),
    dialog?.type === 'edit' ? h(UserDialog, { user: dialog.person, onClose: () => setDialog(null), onSaved: reload }) : null,
    dialog?.type === 'password' ? h(PasswordDialog, { user: dialog.person, onClose: () => setDialog(null), onSaved: reload }) : null);
}
