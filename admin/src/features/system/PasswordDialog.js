import { createElement as h, useState } from 'react';
import { useToast } from '../../app/ToastProvider.js';
import { Modal } from '../../components/Modal.js';
import { Button } from '../../components/Button.js';
import { ActionButton } from '../../components/ActionButton.js';
import { Field } from '../../components/Field.js';
import { useFieldErrors } from '../../hooks/useFieldErrors.js';
import { post } from '../../lib/api.js';
import { t } from '../../lib/i18n.js';
import { PasswordField, generatePassword } from './PasswordField.js';

// Set a new password for someone else's account. Their open sessions end; the password is
// handed over by whoever set it.
export function PasswordDialog({ user, onClose, onSaved }) {
  const toast = useToast();
  const errors = useFieldErrors(['password']);
  const [password, setPassword] = useState(generatePassword);
  const save = async () => {
    try {
      await post(`/users/${user.id}/password`, { password });
      onClose();
      toast(t('passwordChangedOther'), 'ok', 6000);
      onSaved();
    } catch (err) {
      errors.show(err);
    }
  };
  return h(Modal, {
    title: `${t('resetPassword')}: ${user.name}`, onClose,
    footer: [h(Button, { key: 'cancel', onClick: onClose }, t('cancel')), h(ActionButton, { key: 'save', kind: 'primary', action: save }, t('save'))],
  },
  h('div', { className: 'stack', style: { gap: '14px' } },
    h('div', { className: 'form-error', hidden: !errors.general, role: 'alert' }, errors.general),
    h(Field, { label: t('newPassword'), help: t('passwordGiveHint'), ...errors.of('password') },
      h(PasswordField, { value: password, onChange: setPassword }))));
}
