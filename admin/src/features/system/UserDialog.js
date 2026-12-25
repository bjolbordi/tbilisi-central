import { createElement as h, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { Modal } from '../../components/Modal.js';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { Field } from '../../components/Field.js';
import { Switch } from '../../components/Switch.js';
import { useFieldErrors } from '../../hooks/useFieldErrors.js';
import { post, put } from '../../lib/api.js';
import { t, getLang } from '../../lib/i18n.js';
import { PasswordField, generatePassword } from './PasswordField.js';

// Add a staff account, or change one: name, email, role, and for a translator the languages.
// A new account gets a password to hand over; an existing one can be switched off instead.
//   user: the account to change, or null for a new one    onSaved(): the list should load again
export function UserDialog({ user, onClose, onSaved }) {
  const { schema, config } = useSession();
  const toast = useToast();
  const roles = schema.permissions.manageRoles;
  const others = config.locales.filter((l) => l !== config.defaultLocale);
  const errors = useFieldErrors(['name', 'email', 'role', 'locales', 'password']);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [role, setRole] = useState(() => (roles.includes(user?.role || 'editor') ? user?.role || 'editor' : roles[0]));
  const [locales, setLocales] = useState(user?.locales || []);
  const [active, setActive] = useState(user ? user.active : true);
  const [password, setPassword] = useState(() => (user ? '' : generatePassword()));

  const toggleLocale = (l, on) => setLocales((old) => (on ? [...old.filter((x) => x !== l), l] : old.filter((x) => x !== l)));
  const save = async () => {
    const input = { name: name.trim(), email: email.trim(), role, locales: role === 'translator' ? locales : [] };
    try {
      if (user) await put(`/users/${user.id}`, { ...input, active });
      else await post('/users', { ...input, password, uiLang: getLang() });
      onClose();
      toast(user ? t('saved') : t('userCreated'));
      onSaved();
    } catch (err) {
      errors.show(err);
    }
  };

  return h(Modal, {
    title: user ? t('editUser') : t('newUser'), onClose,
    footer: [h(Button, { key: 'cancel', onClick: onClose }, t('cancel')), h(ActionButton, { key: 'save', kind: 'primary', action: save }, user ? t('save') : t('create'))],
  },
  h('div', { className: 'stack', style: { gap: '14px' } },
    h('div', { className: 'form-error', hidden: !errors.general, role: 'alert' }, errors.general),
    h(Field, { label: t('name'), ...errors.of('name') },
      h('input', { className: 'input', type: 'text', maxLength: 80, autoFocus: !user, value: name, onChange: (e) => setName(e.target.value) })),
    h(Field, { label: t('email'), ...errors.of('email') },
      h('input', { className: 'input', type: 'email', autoComplete: 'off', value: email, onChange: (e) => setEmail(e.target.value) })),
    h(Field, { label: t('role'), ...errors.of('role'), after: h('div', { className: 'field-help' }, t(`roleHelp.${role}`)) },
      h('select', { className: 'select', value: role, onChange: (e) => setRole(e.target.value) }, roles.map((r) => h('option', { key: r, value: r }, t(`role.${r}`))))),
    h(Field, { label: t('languages'), help: t('languagesHint'), hidden: role !== 'translator', ...errors.of('locales') },
      h('div', { className: 'checks' }, others.map((l) => h('label', { key: l },
        h('input', { type: 'checkbox', checked: locales.includes(l), onChange: (e) => toggleLocale(l, e.target.checked) }), t(l))))),
    user
      ? h(Switch, { checked: active, onChange: setActive }, t('active'))
      : h(Field, { label: t('password'), help: `${t('passwordHint', { n: config.minPasswordLength })} ${t('passwordGiveHint')}`, ...errors.of('password') },
        h(PasswordField, { value: password, onChange: setPassword }))));
}
