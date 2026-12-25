import { createElement as h, Fragment, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useI18n } from '../../app/I18nProvider.js';
import { useToast } from '../../app/ToastProvider.js';
import { PageHead } from '../../components/PageHead.js';
import { Button } from '../../components/Button.js';
import { Icon } from '../../components/Icon.js';
import { Pill } from '../../components/Pill.js';
import { Field } from '../../components/Field.js';
import { Segmented } from '../../components/Segmented.js';
import { useFieldErrors } from '../../hooks/useFieldErrors.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { post, put } from '../../lib/api.js';
import { t } from '../../lib/i18n.js';

// A card that is a form: a heading, the fields, and Save at the bottom.
function FormCard({ icon, title, busy, onSubmit, general, children }) {
  return h('form', { className: 'card span-6', noValidate: true, onSubmit: (e) => { e.preventDefault(); if (!busy) onSubmit(); } },
    h('div', { className: 'card-head' }, h(Icon, { name: icon, size: 17 }), h('h3', null, title)),
    h('div', { className: 'card-body stack', style: { gap: '14px' } },
      h('div', { className: 'form-error', hidden: !general, role: 'alert' }, general),
      children),
    h('div', { className: 'card-foot' }, h(Button, { kind: 'primary', icon: 'save', type: 'submit', busy }, t('save'))));
}

// Name and interface language. The language is also switched in this browser once it is saved.
function ProfileForm() {
  const { user, setUser } = useSession();
  const { lang, setLang } = useI18n();
  const toast = useToast();
  const errors = useFieldErrors(['name', 'email']);
  const [name, setName] = useState(user.name);
  const [uiLang, setUiLang] = useState(lang);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      const saved = await put('/me', { name: name.trim(), uiLang });
      errors.clear();
      setUser(saved);
      setLang(uiLang);
      toast(t('saved'));
    } catch (err) {
      errors.show(err);
    } finally {
      setBusy(false);
    }
  };

  return h(FormCard, { icon: 'users', title: t('profile'), busy, onSubmit: save, general: errors.general },
    h(Field, { label: t('name'), ...errors.of('name') },
      h('input', { className: 'input', type: 'text', maxLength: 80, value: name, onChange: (e) => setName(e.target.value) })),
    h(Field, { label: t('email'), ...errors.of('email') },
      h('input', { className: 'input', type: 'email', value: user.email, disabled: true })),
    h('div', { className: 'field' }, h('div', { className: 'field-label' }, t('role')),
      h('div', { className: 'row' }, h(Pill, { plain: true, kind: 'accent' }, t(`role.${user.role}`)), h('span', { className: 'muted' }, t(`roleHelp.${user.role}`)))),
    h('div', { className: 'field' }, h('div', { className: 'field-label' }, t('uiLanguage')),
      h(Segmented, { label: t('uiLanguage'), selected: uiLang, onSelect: setUiLang, options: ['ka', 'en'].map((l) => ({ value: l, label: t(l) })) })));
}

// One's own password: the current one, and the new one twice.
function PasswordForm() {
  const { config } = useSession();
  const toast = useToast();
  const errors = useFieldErrors(['current', 'password', 'again']);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    errors.clear();
    if (next !== again) { errors.show({ data: { errors: [{ path: 'again', code: 'passwordMismatch' }] } }); return; }
    setBusy(true);
    try {
      await post('/me/password', { current, password: next });
      setCurrent(''); setNext(''); setAgain('');
      toast(t('passwordChanged'));
    } catch (err) {
      errors.show(err);
    } finally {
      setBusy(false);
    }
  };
  const secret = (value, onChange, autoComplete) => h('input', { className: 'input', type: 'password', autoComplete, value, onChange: (e) => onChange(e.target.value) });

  return h(FormCard, { icon: 'lock', title: t('resetPassword'), busy, onSubmit: save, general: errors.general },
    h(Field, { label: t('currentPassword'), ...errors.of('current') }, secret(current, setCurrent, 'current-password')),
    h(Field, { label: t('newPassword'), help: t('passwordHint', { n: config.minPasswordLength }), ...errors.of('password') }, secret(next, setNext, 'new-password')),
    h(Field, { label: t('repeatPassword'), ...errors.of('again') }, secret(again, setAgain, 'new-password')));
}

// The signed-in person's own account.
export function AccountScreen() {
  const { user } = useSession();
  useDocumentTitle(t('account'));
  return h(Fragment, null,
    h(PageHead, { title: t('account'), sub: user.email }),
    h('div', { className: 'dash' }, h(ProfileForm), h(PasswordForm)));
}
