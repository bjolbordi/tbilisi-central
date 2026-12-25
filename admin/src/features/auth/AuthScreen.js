import { createElement as h, useRef, useState } from 'react';
import { useSession } from '../../app/SessionProvider.js';
import { useI18n } from '../../app/I18nProvider.js';
import { Button } from '../../components/Button.js';
import { Segmented } from '../../components/Segmented.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { post } from '../../lib/api.js';
import { t, firstErrorText } from '../../lib/i18n.js';

function Labelled({ label, help = null, children }) {
  return h('label', { className: 'field' }, h('div', { className: 'field-label' }, label), children, help ? h('div', { className: 'field-help' }, help) : null);
}

// Sign-in, and on a fresh install (`needsSetup`) the form that creates the first owner account.
// A refused attempt shows the server's reason above the fields and puts the cursor back in the
// password field.
export function AuthScreen({ needsSetup }) {
  const { config, signIn } = useSession();
  const { lang, setLang } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef(null);
  useDocumentTitle(t(needsSetup ? 'setupTitle' : 'loginTitle'));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await post(needsSetup ? '/setup' : '/login', { email: email.trim(), password, name: name.trim(), uiLang: lang });
      await signIn(res);
    } catch (err) {
      setError(firstErrorText(err));
      passwordRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return [
    h('div', { key: 'side', className: 'auth-side' },
      h('div', { className: 'auth-brand' }, h('span', { className: 'brand-mark' }), 'Tbilisi Central'),
      h('div', { className: 'auth-lead' }, h('h1', null, t('loginLead')), h('p', null, t('loginLeadText'))),
      h('div')),
    h('div', { key: 'main', className: 'auth-main' }, h('div', { className: 'auth-card' },
      h('h2', null, t(needsSetup ? 'setupTitle' : 'loginTitle')),
      h('p', { className: 'sub' }, t(needsSetup ? 'setupSub' : 'loginSub')),
      h('form', { noValidate: true, onSubmit: submit },
        h('div', { className: 'form-error', hidden: !error, role: 'alert' }, error),
        needsSetup ? h(Labelled, { label: t('name') },
          h('input', { className: 'input', type: 'text', autoComplete: 'name', required: true, value: name, onChange: (e) => setName(e.target.value) })) : null,
        h(Labelled, { label: t('email') },
          h('input', { className: 'input', type: 'email', autoComplete: 'username', required: true, autoFocus: true, value: email, onChange: (e) => setEmail(e.target.value) })),
        h(Labelled, { label: t('password'), help: needsSetup ? t('passwordHint', { n: config.minPasswordLength }) : null },
          h('input', { ref: passwordRef, className: 'input', type: 'password', autoComplete: needsSetup ? 'new-password' : 'current-password', required: true, value: password, onChange: (e) => setPassword(e.target.value) })),
        h(Button, { kind: 'primary', type: 'submit', busy }, t(needsSetup ? 'setupButton' : 'signIn'))),
      h('div', { className: 'auth-foot' }, h('span', null, t('uiLanguage')),
        h(Segmented, { label: t('uiLanguage'), selected: lang, onSelect: setLang, options: ['ka', 'en'].map((l) => ({ value: l, label: l.toUpperCase() })) })))),
  ];
}
